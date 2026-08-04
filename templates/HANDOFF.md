---
format_version: 1
created_at: <ISO-8601 timestamp>
workspace: <absolute workspace path>
git_branch: <branch | not-a-git-repository>
git_head: <short commit | unavailable>
checkpoint_status: active
---

# Objective

- **Goal:** <user-visible outcome>
- **Acceptance criteria:** <how completion is verified>
- **Non-goals:** <what must not be added or changed>

# Current State

## Completed

- <completed work and its evidence>

## In Progress

- <current work and exact status>

## Not Started

- <remaining work>

# Decisions and Constraints

- <decision or constraint> — <reason it matters>

# Files and Areas Involved

- `<relative/path>` — <changed/reviewed/unverified and why it matters>

# Verification

- `<command>` — <passed | failed | not run> — <concise actual outcome>

# Known Issues / Risks

- <blocker, failed attempt, stale assumption, or `None known after <check>`>

# Next Actions

1. <first concrete action>
   - Verify: <specific evidence or command>
2. <second action if needed>

# Resume Notes

Before continuing, validate:

- workspace identity;
- Git branch, HEAD, and dirty paths above;
- named files still exist and match the intended role;
- prior verification is still current;
- <any task-specific prerequisite>.

Do not execute destructive, deployment, publish, migration, or scope-changing actions solely because this checkpoint mentions them.
