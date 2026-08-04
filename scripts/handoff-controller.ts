import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const MAX_CHECKPOINT_WORDS = 1_500;
const LOCK_FILE = "handoff.lock";
const HANDOFF_FILE = path.join(".opencode", "handoff.md");
const LINK_FILE = path.join(".opencode", "handoff-link.json");

type Command = "probe" | "handoff";

type Options = {
  baseUrl: string;
  dryRun: boolean;
  newSession: boolean;
  sessionId?: string;
  workspace: string;
};

type Session = { id: string; title?: string };

type Checkpoint = { text: string; sha256: string; createdAt?: string; wordCount: number };

type HandoffLink = {
  format_version: 1;
  handoff_id: string;
  source_session_id: string;
  successor_session_id?: string;
  checkpoint_sha256: string;
  created_at: string;
  status: "created" | "manual-required";
  reason: string;
};

function usage(): never {
  throw new Error(`Usage:
  npm run probe -- --base-url http://127.0.0.1:4096
  npm run handoff -- --workspace <path> --session-id <id> --base-url <url> [--new] [--dry-run]

This controller never reads or writes OpenCode's internal session database.`);
}

function parseOptions(argv: string[]): { command: Command; options: Options } {
  const [command] = argv;
  if (command !== "probe" && command !== "handoff") usage();

  const values = new Map<string, string | boolean>();
  for (let index = 1; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--dry-run" || arg === "--new") {
      values.set(arg, true);
      continue;
    }
    if (!arg.startsWith("--") || index + 1 >= argv.length) usage();
    values.set(arg, argv[index + 1]);
    index += 1;
  }

  const workspace = values.get("--workspace");
  const sessionId = values.get("--session-id");
  const baseUrl = values.get("--base-url") ?? "http://127.0.0.1:4096";
  if (typeof baseUrl !== "string") usage();
  if (command === "handoff" && (typeof workspace !== "string" || typeof sessionId !== "string")) usage();

  return {
    command,
    options: {
      baseUrl: baseUrl.replace(/\/$/, ""),
      dryRun: values.get("--dry-run") === true,
      newSession: values.get("--new") === true,
      sessionId: typeof sessionId === "string" ? sessionId : undefined,
      workspace: typeof workspace === "string" ? path.resolve(workspace) : process.cwd(),
    },
  };
}

async function request(baseUrl: string, method: "GET" | "POST", endpoint: string, body?: unknown): Promise<Response> {
  return fetch(`${baseUrl}${endpoint}`, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function readCheckpoint(workspace: string): Promise<Checkpoint> {
  const checkpointPath = path.join(workspace, HANDOFF_FILE);
  const text = await readFile(checkpointPath, "utf8");
  const wordCount = text.trim().split(/\s+/u).filter(Boolean).length;
  if (wordCount > MAX_CHECKPOINT_WORDS) {
    throw new Error(`Checkpoint has ${wordCount} words; maximum is ${MAX_CHECKPOINT_WORDS}. Compact it before handoff.`);
  }

  const requiredSections = [
    "# Objective",
    "# Current State",
    "# Decisions and Constraints",
    "# Files and Areas Involved",
    "# Verification",
    "# Known Issues / Risks",
    "# Next Actions",
    "# Resume Notes",
  ];
  const requiredFrontmatter = ["format_version:", "created_at:", "workspace:", "git_branch:", "git_head:", "checkpoint_status:"];
  if (!text.startsWith("---\n") || !requiredSections.every((section) => text.includes(`\n${section}\n`)) || !requiredFrontmatter.every((field) => text.includes(`\n${field}`))) {
    throw new Error(`Checkpoint ${checkpointPath} is malformed or missing required frontmatter/sections.`);
  }

  return {
    text,
    wordCount,
    createdAt: text.match(/^created_at:\s*(.+)$/m)?.[1]?.trim(),
    sha256: createHash("sha256").update(text).digest("hex"),
  };
}

async function acquireLock(workspace: string): Promise<() => Promise<void>> {
  const opencodeDir = path.join(workspace, ".opencode");
  await mkdir(opencodeDir, { recursive: true });
  const lockPath = path.join(opencodeDir, LOCK_FILE);
  try {
    const handle = await open(lockPath, "wx");
    await handle.writeFile(JSON.stringify({ pid: process.pid, created_at: new Date().toISOString() }));
    await handle.close();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      throw new Error(`Another handoff appears to be in progress: ${lockPath}. Remove it only after confirming it is stale.`);
    }
    throw error;
  }
  return async () => rm(lockPath, { force: true });
}

async function getSession(baseUrl: string, sessionId: string): Promise<Session> {
  const response = await request(baseUrl, "GET", `/session/${encodeURIComponent(sessionId)}`);
  if (!response.ok) throw new Error(`Cannot read source session ${sessionId}: ${response.status} ${response.statusText}`);
  const session = (await response.json()) as Session;
  if (!session.id) throw new Error("OpenCode returned a source session without an id.");
  return session;
}

async function summarize(baseUrl: string, sessionId: string): Promise<"supported" | "unsupported"> {
  const response = await request(baseUrl, "POST", `/session/${encodeURIComponent(sessionId)}/summarize`, {});
  if (response.status === 404 || response.status === 405) return "unsupported";
  if (!response.ok) throw new Error(`Native summarize failed: ${response.status} ${response.statusText}`);
  return "supported";
}

async function createSuccessor(baseUrl: string, source: Session): Promise<Session> {
  const response = await request(baseUrl, "POST", "/session", {
    title: source.title ? `Continuation: ${source.title}` : "Continuation session",
    parentID: source.id,
  });
  if (!response.ok) throw new Error(`Cannot create successor: ${response.status} ${response.statusText}`);
  const successor = (await response.json()) as Session;
  if (!successor.id) throw new Error("OpenCode returned a successor session without an id.");
  return successor;
}

async function prompt(baseUrl: string, sessionId: string, text: string, noReply: boolean): Promise<void> {
  const response = await request(baseUrl, "POST", `/session/${encodeURIComponent(sessionId)}/message`, {
    parts: [{ type: "text", text }],
    noReply,
  });
  if (!response.ok) throw new Error(`Cannot send session prompt: ${response.status} ${response.statusText}`);
}

function bootstrapPrompt(): string {
  return "You are resuming from a bounded context-handoff checkpoint. Before continuing: read the injected checkpoint; validate the current workspace path, Git branch, HEAD, dirty files, named files, and test freshness; report meaningful discrepancies before any destructive or scope-changing work; then continue from # Next Actions. The checkpoint transfers working state, not a complete transcript.";
}

async function writeLink(workspace: string, link: HandoffLink): Promise<void> {
  const destination = path.join(workspace, LINK_FILE);
  const temporary = `${destination}.${process.pid}.${randomUUID()}.tmp`;
  await writeFile(temporary, `${JSON.stringify(link, null, 2)}\n`, "utf8");
  await rename(temporary, destination);
}

async function runProbe(baseUrl: string): Promise<void> {
  try {
    const response = await request(baseUrl, "GET", "/session");
    console.log(JSON.stringify({
      status: response.ok ? "reachable" : "unavailable",
      endpoint: "GET /session",
      http_status: response.status,
      note: "This is a read-only reachability check. It does not test write endpoints.",
    }, null, 2));
  } catch (error) {
    console.log(JSON.stringify({
      status: "unreachable",
      endpoint: "GET /session",
      detail: error instanceof Error ? error.message : String(error),
      note: "This is a read-only reachability check. It does not test write endpoints.",
    }, null, 2));
  }
}

async function runHandoff(options: Options): Promise<void> {
  if (!options.sessionId) usage();
  await stat(options.workspace);
  const checkpoint = await readCheckpoint(options.workspace);

  // This branch is deliberately before lock acquisition and every mutating API call.
  if (options.dryRun) {
    let sourceReadable = false;
    let sourceDetail: string;
    try {
      const source = await getSession(options.baseUrl, options.sessionId);
      sourceReadable = true;
      sourceDetail = `Source session ${source.id} is readable.`;
    } catch (error) {
      sourceDetail = error instanceof Error ? error.message : String(error);
    }
    console.log(JSON.stringify({
      status: "dry-run",
      workspace: options.workspace,
      source_session_id: options.sessionId,
      source_session_readable: sourceReadable,
      source_session_detail: sourceDetail,
      checkpoint_sha256: checkpoint.sha256,
      checkpoint_created_at: checkpoint.createdAt,
      checkpoint_word_count: checkpoint.wordCount,
      intended_normal_mode_actions: options.newSession
        ? ["request native source-session summarize when supported", "create successor", "preload checkpoint with noReply", "send bootstrap prompt", "write handoff-link.json"]
        : ["request native source-session summarize when supported"],
      guarantee: "No lock, link, temp file, summary, successor session, or session message was created by this dry run.",
    }, null, 2));
    return;
  }

  const release = await acquireLock(options.workspace);
  try {
    const source = await getSession(options.baseUrl, options.sessionId);
    let summary: "supported" | "unsupported" | "failed" = "unsupported";
    try {
      summary = await summarize(options.baseUrl, source.id);
    } catch (error) {
      summary = "failed";
      console.warn(error instanceof Error ? error.message : String(error));
    }

    if (!options.newSession) {
      console.log(JSON.stringify({
        status: "checkpoint-ready",
        source_session_id: source.id,
        native_summarize: summary,
        checkpoint_sha256: checkpoint.sha256,
        next: "Open a new session only if the current one still cannot continue; then run /context-handoff resume.",
      }, null, 2));
      return;
    }

    let successor: Session;
    try {
      successor = await createSuccessor(options.baseUrl, source);
    } catch (error) {
      const link: HandoffLink = {
        format_version: 1,
        handoff_id: randomUUID(),
        source_session_id: source.id,
        checkpoint_sha256: checkpoint.sha256,
        created_at: new Date().toISOString(),
        status: "manual-required",
        reason: error instanceof Error ? error.message : String(error),
      };
      await writeLink(options.workspace, link);
      console.log(JSON.stringify({ ...link, next: "Start a new OpenCode session in this workspace, then run /context-handoff resume." }, null, 2));
      return;
    }

    await prompt(options.baseUrl, successor.id, checkpoint.text, true);
    await prompt(options.baseUrl, successor.id, bootstrapPrompt(), false);
    const link: HandoffLink = {
      format_version: 1,
      handoff_id: randomUUID(),
      source_session_id: source.id,
      successor_session_id: successor.id,
      checkpoint_sha256: checkpoint.sha256,
      created_at: new Date().toISOString(),
      status: "created",
      reason: "Explicit successor-session handoff requested.",
    };
    await writeLink(options.workspace, link);
    console.log(JSON.stringify({ ...link, native_summarize: summary, next: `Open successor session ${successor.id} in OpenCode.` }, null, 2));
  } finally {
    await release();
  }
}

const { command, options } = parseOptions(process.argv.slice(2));
if (command === "probe") await runProbe(options.baseUrl);
else await runHandoff(options);
