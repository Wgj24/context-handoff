# Handoff checkpoint format

The latest checkpoint lives at `<workspace>/.opencode/handoff.md`. It transfers compact, auditable **working state** into a new session; it does not reproduce an OpenCode transcript.

A new session's `resume` workflow reads this Markdown checkpoint only. It does not restore the old session, its native compacted summary, its tool history, its model context, or any internal OpenCode storage.

## Size and scope

- Target 500–1,200 words; hard practical maximum: 1,500 words.
- Use paths relative to the workspace root whenever possible.
- Keep exact failure text only when it determines the next action.
- Reference durable evidence—files, tests, issue IDs, URLs, commits—instead of embedding long logs or documents.
- Record only one current checkpoint. Replacing it requires an explicit checkpoint request and transparent overwrite notice.

## Required frontmatter

```yaml
---
format_version: 1
created_at: 2026-08-04T12:00:00Z
workspace: C:\path\to\workspace
git_branch: feature/example # or not-a-git-repository
git_head: abc1234 # or unavailable
checkpoint_status: active
---
```

`created_at` must be an ISO-8601 timestamp. `workspace`, Git values, and status describe observed facts, not guarantees for the next session.

## Required sections

```md
# Objective

# Current State

# Decisions and Constraints

# Files and Areas Involved

# Verification

# Known Issues / Risks

# Next Actions

# Resume Notes
```

### `# Objective`

State the user-visible goal, acceptance criteria, and non-goals. Do not write a vague label such as “continue task.”

### `# Current State`

Separate completed, in-progress, and not-started work. Each completed item needs a concrete basis: changed file, command outcome, review result, or user decision.

### `# Decisions and Constraints`

Record durable technical decisions, user constraints, rejected approaches when they prevent future repetition, and concise rationale. Do not preserve transient speculation.

### `# Files and Areas Involved`

List only files/directories that a successor needs to inspect. Explain why each matters and whether it was changed, reviewed, or remains unverified.

### `# Verification`

Record actual commands and outcomes:

```md
- `npm test` — passed on 2026-08-04.
- `npm run typecheck` — not run; required after the controller is added.
```

Never report an intended command as a success. Test results are historical and must be re-evaluated if workspace state changed.

### `# Known Issues / Risks`

List concrete blockers, failures, unresolved questions, stale assumptions, or changes that need user approval. State `none known` only after checking the relevant state.

### `# Next Actions`

Give the next concrete action and its expected verification. A successor should be able to start here without re-reading the whole history.

### `# Resume Notes`

Tell a new session exactly what to validate before proceeding: workspace identity, Git branch/HEAD/status, files, processes, test freshness, external tickets, or user decisions.

## Secret redaction

Never write API keys, access tokens, credentials, passwords, private keys, raw `.env` values, cookies, personal data, or complete sensitive logs. If a credential matters to the workflow, say only that it is configured and where normal setup instructions live.

## Staleness and malformed input

A resuming agent must not blindly trust a checkpoint. It should validate the recorded workspace, Git state, named files, and time-sensitive verification. On a malformed, oversized, or missing checkpoint, it must report the issue and ask whether to repair it or start fresh.
