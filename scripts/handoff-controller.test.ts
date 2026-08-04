import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { once } from "node:events";

const root = path.resolve(import.meta.dirname, "..");
const controller = path.join(root, "scripts", "handoff-controller.ts");

async function createWorkspace(): Promise<string> {
  const workspace = await mkdtemp(path.join(tmpdir(), "context-handoff-test-"));
  await mkdir(path.join(workspace, ".opencode"));
  await writeFile(path.join(workspace, ".opencode", "handoff.md"), `---
format_version: 1
created_at: 2026-08-04T12:00:00Z
workspace: ${workspace}
git_branch: test
git_head: abc1234
checkpoint_status: active
---

# Objective

Test handoff.

# Current State

Ready.

# Decisions and Constraints

- Preserve source session.

# Files and Areas Involved

- \`README.md\` — documentation.

# Verification

- \`npm test\` — not run.

# Known Issues / Risks

- None known after local setup.

# Next Actions

1. Verify continuation.

# Resume Notes

Validate current workspace.
`);
  return workspace;
}

async function run(args: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  const child = spawn(process.execPath, [path.join(root, "node_modules", "tsx", "dist", "cli.mjs"), controller, ...args], { cwd: root, windowsHide: true });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk) => { stdout += chunk; });
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  const [code] = await once(child, "close") as [number];
  return { code, stdout, stderr };
}

async function main(): Promise<void> {
  const requests: Array<{ method?: string; url?: string; body: string }> = [];
  const server = createServer(async (request: IncomingMessage, response: ServerResponse) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    requests.push({ method: request.method, url: request.url, body });

    if (request.method === "GET" && request.url === "/session/ses_source") {
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify({ id: "ses_source", title: "Source task" }));
      return;
    }
    if (request.method === "POST" && request.url === "/session/ses_source/summarize") {
      response.end(JSON.stringify({ ok: true }));
      return;
    }
    if (request.method === "POST" && request.url === "/session") {
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify({ id: "ses_successor" }));
      return;
    }
    if (request.method === "POST" && request.url === "/session/ses_successor/message") {
      response.end(JSON.stringify({ ok: true }));
      return;
    }
    response.statusCode = 404;
    response.end();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const workspace = await createWorkspace();
    const dryRun = await run(["handoff", "--workspace", workspace, "--session-id", "ses_source", "--base-url", baseUrl, "--new", "--dry-run"]);
    assert.equal(dryRun.code, 0, dryRun.stderr);
    assert.deepEqual(requests.map((entry) => `${entry.method} ${entry.url}`), ["GET /session/ses_source"]);
    const dryFiles = await readdir(path.join(workspace, ".opencode"));
    assert.deepEqual(dryFiles, ["handoff.md"]);

    requests.length = 0;
    const normal = await run(["handoff", "--workspace", workspace, "--session-id", "ses_source", "--base-url", baseUrl, "--new"]);
    assert.equal(normal.code, 0, normal.stderr);
    assert.deepEqual(requests.map((entry) => `${entry.method} ${entry.url}`), [
      "GET /session/ses_source",
      "POST /session/ses_source/summarize",
      "POST /session",
      "POST /session/ses_successor/message",
      "POST /session/ses_successor/message",
    ]);
    assert.match(requests[3].body, /"noReply":true/);
    assert.match(requests[4].body, /"noReply":false/);
    const link = JSON.parse(await readFile(path.join(workspace, ".opencode", "handoff-link.json"), "utf8"));
    assert.equal(link.source_session_id, "ses_source");
    assert.equal(link.successor_session_id, "ses_successor");

    console.log("handoff-controller tests passed");
  } finally {
    server.close();
  }
}

await main();
