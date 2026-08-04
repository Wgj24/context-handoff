# Context Handoff for OpenCode

A small, reliable bridge between OpenCode sessions.

When a long task needs a fresh session, this skill writes one compact, workspace-local checkpoint. The next session reads that checkpoint, validates the workspace, and continues from the recorded next action.

## What it does

- Creates one bounded checkpoint at `<workspace>/.opencode/handoff.md`.
- Preserves task goal, decisions, constraints, changed files, verification, blockers, and next actions.
- Lets a new session recover **working state** with `/context-handoff resume`.
- Optionally creates a successor session through an OpenCode Server API controller.
- Keeps only the latest checkpoint, so checkpoint files do not accumulate.

## What it does not do

`/context-handoff resume` **does not restore the previous OpenCode session**. It does not load a transcript, tool history, model context, hidden reasoning, native compact summary, or OpenCode SQLite data.

It reads only `.opencode/handoff.md`. Information omitted from that bounded file must be rediscovered from the workspace, repository, tests, issue tracker, or the user.

The skill never reads, writes, copies, or modifies OpenCode's internal database.

## Quick start

### 1. Install the skill

Global installation:

```text
<OpenCode config directory>/skills/context-handoff/
```

Project-local installation:

```text
<project>/.opencode/skills/context-handoff/
```

Copy this repository's skill files there, then restart/reload OpenCode.

### 2. Before leaving a long session

```text
/context-handoff checkpoint
```

The agent writes or replaces:

```text
<project>/.opencode/handoff.md
```

### 3. In a new session, in the same workspace

```text
/context-handoff resume
```

The agent reads the checkpoint, validates Git/filesystem facts that may have changed, reports discrepancies, and resumes from `# Next Actions`.

See [the full usage guide](docs/USAGE.md).

## Retention model

For each workspace, the default state has a fixed upper bound:

```text
.opencode/handoff.md        # one latest checkpoint
.opencode/handoff-link.json # one latest controller handoff mapping, if used
```

A later checkpoint replaces the earlier checkpoint with a complete current snapshot. It must retain still-valid decisions and constraints; it must not write only the latest incremental changes.

This model assumes one active task chain per workspace. Concurrent unrelated task chains in one workspace can overwrite each other's single checkpoint; use separate worktrees/workspaces or extend the design with explicit task-chain IDs.

## Native compaction vs handoff

OpenCode native summarize/compact and this skill solve different problems:

- **Native summarize:** compacts the current source session so it may continue.
- **Context handoff:** creates a small external state package for a genuinely new session.

The optional controller may request native summarization of the source session first. That native operation is not exported into the successor. A successor receives the bounded checkpoint and a validation-first bootstrap prompt only.

## Optional controller

The manual flow above is the recommended default. The Node controller is optional and needs a running OpenCode Server API plus Node.js 22+.

```bash
npm ci
npm run probe -- --base-url http://127.0.0.1:4096
npm run handoff -- --workspace "/path/to/project" --session-id ses_example --base-url http://127.0.0.1:4096 --new
```

On Windows, quote a workspace path with spaces:

```powershell
npm run handoff -- --workspace "C:\work\my project" --session-id ses_example --base-url http://127.0.0.1:4096 --new
```

`--new` is required before the controller creates a successor session. It preloads the checkpoint with `noReply: true`, then sends a prompt requiring workspace validation. You still manually open the successor session in OpenCode.

### Dry run

```bash
npm run handoff -- --workspace "/path/to/project" --session-id ses_example --base-url http://127.0.0.1:4096 --new --dry-run
```

Dry run validates the local checkpoint and performs at most `GET /session/{id}`. It creates no lock, link, temporary file, session summary, successor session, or session message.

## Privacy and Git

Checkpoints can contain task details, paths, test outcomes, and issue references. This repository's `.gitignore` excludes generated handoff files by default. Never put credentials, API keys, tokens, passwords, private keys, raw environment values, or sensitive logs in a checkpoint.

`node_modules/` and local `.claude/` configuration are also ignored. Commit `package-lock.json` for reproducible installs.

## Development

```bash
npm ci
npm run typecheck
npm test
```

## License

[MIT](LICENSE)
