# Usage guide

## Choose the right workflow

| Situation | Use |
| --- | --- |
| The current session is long but still usable | OpenCode native summarize/compact, if available |
| You are about to leave a session or need a safe recovery point | `/context-handoff checkpoint` |
| You opened a fresh session in the same workspace | `/context-handoff resume` |
| You run an OpenCode Server API and explicitly want a successor created | the optional controller with `--new` |

The recommended default is always:

```text
checkpoint → open a new session → resume
```

## Manual checkpoint and resume

### Create or refresh a checkpoint

In the old session:

```text
/context-handoff checkpoint
```

The agent inspects current workspace state and writes:

```text
<workspace>/.opencode/handoff.md
```

It should include a complete current snapshot, not only work since the previous checkpoint. A later checkpoint replaces the previous one.

### Resume in a fresh session

Open a new OpenCode session in the **same workspace**, then enter:

```text
/context-handoff resume
```

The agent will:

1. read `.opencode/handoff.md`;
2. state the previous objective, current status, blockers, and next action;
3. validate workspace path, relevant files, and recorded Git state;
4. treat old test results as historical until current state confirms them; and
5. continue only after meaningful discrepancies are resolved.

### Important limitation

Resume does **not** load the prior conversation. It gets only what is in the checkpoint. The checkpoint is intentionally bounded so a fresh session starts with plenty of context room.

## Checkpoint quality checklist

Before relying on a checkpoint, make sure it has:

- a specific objective and acceptance criteria;
- completed, in-progress, and not-started work;
- durable decisions and hard constraints;
- relevant files with their role/state;
- real command/test outcomes;
- unresolved blockers and risks;
- one concrete next action; and
- resume-time validation notes.

Do not include raw build logs, full diffs, credentials, or conversation transcripts. Link to evidence instead.

## Optional semi-automatic controller

The controller is for users who run an OpenCode Server API and want a successor session created for them. It is not required for manual checkpoint/resume.

### Setup

```bash
npm ci
npm run typecheck
npm test
```

Verify the Server API is reachable using a read-only check:

```bash
npm run probe -- --base-url http://127.0.0.1:4096
```

`probe` checks only `GET /session`; it does not test or invoke write endpoints.

### Safe dry run

With a completed `.opencode/handoff.md`:

```bash
npm run handoff -- \
  --workspace "/path/to/project" \
  --session-id ses_example \
  --base-url http://127.0.0.1:4096 \
  --new \
  --dry-run
```

Dry run performs local checkpoint validation and, when possible, reads the source session with `GET /session/{id}`. It does not create or remove any runtime file and does not make any mutating server request.

### Create a successor explicitly

```bash
npm run handoff -- \
  --workspace "/path/to/project" \
  --session-id ses_example \
  --base-url http://127.0.0.1:4096 \
  --new
```

Normal `--new` mode:

1. reads the source session;
2. requests native source-session summarization if that endpoint is supported;
3. creates a successor session;
4. injects the checkpoint with `noReply: true`;
5. sends a validation-first bootstrap prompt; and
6. writes `.opencode/handoff-link.json` with the source/successor IDs.

The source session remains in OpenCode. It is not cloned, deleted, or rewritten by this tool. Open the printed successor ID manually in OpenCode.

## Recovery and troubleshooting

### Missing checkpoint

Create a checkpoint in the old session if possible. Otherwise start fresh and inspect the workspace/repository directly; do not invent prior state.

### Malformed or oversized checkpoint

Repair it with `/context-handoff checkpoint`. The controller rejects missing required sections and checkpoints over 1,500 words.

### Workspace or Git mismatch

A checkpoint may have been created before a branch switch, rebase, manual edit, or another agent's change. Stop before destructive work, inspect the current workspace, and update the checkpoint once the real state is understood.

### Server unavailable or unsupported

Use the manual flow. The controller fails closed: it does not touch internal OpenCode storage or create a successor when it cannot safely call the required public API.

### Stale lock

A controller crash can leave `.opencode/handoff.lock`. Verify no controller is running for that workspace before removing it. Do not delete it merely because a handoff command reports it.

## Sharing policy

The default `.gitignore` excludes generated handoff state because it may contain task details. If a team deliberately wants a shared handoff, review/redact it and choose a separate, explicit documentation location. Do not silently commit runtime `.opencode/handoff.md` files.
