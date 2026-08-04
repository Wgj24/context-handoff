---
name: context-handoff
description: Preserve reliable task continuity across OpenCode sessions. Use when the user asks to checkpoint work, hand off a long task, continue from a prior session, resume after context exhaustion, or prepare a fresh session without repeating prior investigation.
---

# Context Handoff

Use this skill to transfer **working state**, not to copy a conversation. The authoritative source for code state is always the current workspace; OpenCode's session history stays untouched.

Runtime files:

- `<workspace>/.opencode/handoff.md` — the one latest checkpoint.
- `<workspace>/.opencode/handoff-link.json` — the latest controller source/successor mapping, only when the optional controller is used.

`resume` reads **only** `handoff.md` in the currently open session. It does not load, import, clone, replay, or restore the prior OpenCode transcript, tool history, model context, native summary, hidden reasoning, or SQLite records.

Read [the handoff format](references/handoff-format.md) before writing or resuming a checkpoint. Use [the template](templates/HANDOFF.md) for a new checkpoint.

## Non-negotiable boundaries

- Do not read, write, query, copy, or edit OpenCode's internal database or session files.
- Do not claim the checkpoint contains the entire prior conversation.
- Do not include credentials, tokens, passwords, private keys, raw environment variables, or sensitive logs.
- Do not overwrite an existing checkpoint silently: report its timestamp and that it will be replaced.
- Keep the checkpoint bounded. Target 500–1,200 words; do not exceed 1,500 words.
- Mark unknown, stale, failed, or unverified facts explicitly. Never turn an intended command into a passed command.
- Do not run consequential actions merely because a checkpoint mentions them. Resume-time validation and normal user confirmation still apply.

## `checkpoint` mode

Use when the user invokes `/context-handoff checkpoint` or explicitly asks to save a handoff/checkpoint.

1. Identify the workspace root and inspect the current work before summarizing.
   - Read the relevant files, diff, TODOs, and recent tool results.
   - If Git is available, record branch, `HEAD`, and concise dirty-path status.
   - Do not include raw large logs; keep a precise evidence reference or a one-line relevant outcome.
2. If `.opencode/handoff.md` exists, read its frontmatter first. Tell the user it will be replaced and cite its `created_at` value when present.
3. Build a **complete replacement checkpoint**, not an incremental changelog. Preserve every still-valid objective, decision, constraint, blocker, and pending action from the old checkpoint unless current workspace evidence or user direction shows it is obsolete.
4. Build the replacement using the required format:
   - objective and acceptance criteria;
   - current state: done, in progress, and not started;
   - confirmed decisions and hard constraints, with rationale when it changes future work;
   - important files and why they matter;
   - verification commands and actual outcomes;
   - blockers, risks, and unverified assumptions;
   - one concrete next action and its verification.
5. Redact secrets. Replace sensitive values with a neutral note such as `credential configured; value intentionally omitted` only when that fact matters.
6. Write `.opencode/handoff.md` with the template structure. Write only after the current workspace state supports the claims.
7. Report the path, size/status, what was not verified, and the next action. Explain that a new session should invoke `/context-handoff resume`.

If native OpenCode summarization is available in the current interface and the live session is under context pressure, use it before or alongside checkpointing. It may keep the current session usable. Never inspect or manipulate native summary records.

## `resume` mode

Use when the user invokes `/context-handoff resume` or asks to continue from a previous checkpoint. This mode reads the bounded checkpoint only; it does not restore or compress the old OpenCode session.

1. Locate `<workspace>/.opencode/handoff.md`. If it is missing, state that plainly; do not fabricate a prior state.
2. Read and validate the frontmatter and required sections. If the file is malformed, stale, too large, or missing required information, describe the problem and ask whether to repair it or start fresh.
3. Present a concise resume confirmation:
   - objective;
   - checkpoint age and source workspace;
   - current status;
   - blockers;
   - exact next action.
4. Validate volatile facts before relying on them:
   - workspace identity and named files;
   - Git branch, `HEAD`, and dirty state when recorded;
   - whether previously named tests/results are still current;
   - whether the checkpoint's stated preconditions still hold.
5. On a meaningful mismatch, stop before destructive or scope-changing work. State the mismatch and ask the user how to proceed, or re-evaluate the current workspace if the required correction is clear and safe.
6. Once state is validated, continue from `Next Actions`. Do not repeat completed investigation unless validation shows it is necessary.

## `handoff` mode

Use when the user invokes `/context-handoff handoff` or asks to prepare a successor session.

1. Run the full `checkpoint` workflow first.
2. Prefer native OpenCode summarize/compact for the current session if available; if it restores enough room, remain in the same session.
3. If a fresh session is still required, tell the user that the safe handoff is semantic rather than transcript cloning:
   - create a successor only through a documented OpenCode server/SDK surface or an approved external controller;
   - preload only the bounded checkpoint, not raw history or a source native summary;
   - require the successor to run the `resume` validation workflow;
   - retain the source session unchanged;
   - never automate terminal UI switching with keystrokes or screen automation.
4. If no verified controller is available, give the user this exact recovery action:

```text
Open a new OpenCode session in the same workspace, then run:
/context-handoff resume
```

## Updating after a handoff

After meaningful milestones, refresh the one latest checkpoint with `checkpoint` mode. Do not maintain a chain of summaries of summaries. Keep detailed evidence in the repository, tests, issue tracker, or explicit files that can be read on demand.
