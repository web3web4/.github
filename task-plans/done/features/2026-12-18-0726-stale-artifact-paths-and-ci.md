---
created: 2026-12-18 07:26
created_by: '[AI: Copilot SDK]'
summary: "check reports paths that still name an artifact's old folder; a reusable workflow runs check in every consumer"
issue:
pr:
---

## Context

The folder is the status, so every move changes an artifact's path. Any Markdown file that names the old path is then wrong, and nothing reports it. privaticai had two such paths (`docs/VERIFICATION.md` and `task-plans/todo/scratch.md` still pointed into `doing/` for an artifact in `done/`); they were found by hand in privaticai `2026-12-18-0713-align-task-plans-with-skill-update.md`.

The same task added a `check` job to privaticai's own `standards.yml`. No other consumer gets it: the adoption kit ships no such job, so template problems build up unseen until the refresh prompt runs, which is how privaticai collected 8.

## Plan

- [x] `plans.mjs check`: scan every Markdown file in the repository (skip dot folders and `node_modules`) for `<status>/<category>/<artifact file name>`. Report a match whose file name is an artifact here but whose folder is not where it is now, with the current path. A file name that is not an artifact here (another repository's) is ignored. `check FILE` also reports the stale paths that point to FILE, because a move is what breaks them.
- [x] `--help` names the new rule and stays at 25 lines or fewer.
- [x] Test in `plans.test.mjs`: stale absolute and relative paths are reported, correct paths, other repositories' artifacts and `node_modules` are not, and `check FILE` shows the stale paths to FILE.
- [x] `SKILL.md`: Procedure 2 says a move breaks paths and `check` lists them; Procedure 4 step 5 says to fix them.
- [x] New reusable workflow `.github/workflows/task-plans-check.yml`: no inputs, runs the consumer's vendored `plans.mjs check`.
- [x] Adoption path, all three files: `AGENTS-init.md` step 5 YAML, its explanation and the Checklist; `prompts.md` prompts 2 and 3; `AGENTS-template.md` `Commands` example.
- [x] Indexes: `engineering-standards/README.md` Reusable Workflows, root `README.md`, this repository's `AGENTS.md` (workflow list, the "move together" rule), the comment in this repository's `standards.yml`.
- [x] Mirror the skill folder into privaticai and switch its inline `task-plans` job to the reusable workflow.
- [x] Every path, command and link verified to exist. Downstream consumers named.
- [x] Gates: markdownlint on changed files, `actionlint`, both `node --test` files, `plans.mjs check` here and in privaticai.

## Rationale

The path check lives in `check`, not in a separate link checker. Only the script knows where every artifact is now, so it can name the correct path; a generic link checker can only say "not found", and it misses paths in code spans, which is how most docs here cite artifacts.

Only Markdown is scanned. A grep of privaticai found artifact paths only in `.md` files.

A reusable workflow instead of a YAML job pasted into each consumer: the org already ships its checks that way (`skills-drift.yml`, `agents-md-check.yml`), so a change to the job (Node version, path) reaches every consumer without a copy step.

---

## Outcome

`plans.mjs check` now scans every Markdown file in the repository, except dot folders and `node_modules`, for `<status>/<category>/<artifact file name>`. It reports a path whose file name is an artifact here but whose folder is not where the artifact is now, and names the current path. `check FILE` also shows the stale paths that point to FILE, so the per-file check in Procedures 2 and 4 catches what the move broke. The walk is sorted, so the output is the same on every OS. `--help` is 21 lines. A new test covers absolute and relative paths, a correct path on the same line, another repository's artifact, `node_modules`, and `check FILE`.

`SKILL.md` Procedure 2 gains a step: run `check <moved file>` after each move and fix what it lists. Procedure 4 step 5 says the same.

The new reusable workflow `task-plans-check.yml` runs the consumer's vendored `check`. The adoption path names it in all three places (`AGENTS-init.md` step 5 YAML, its explanation and the Checklist; `prompts.md` prompts 2 and 3; the `AGENTS-template.md` `Commands` example), and the indexes list it (`engineering-standards/README.md`, root `README.md`, `AGENTS.md`). privaticai mirrors the skill folder byte for byte, and its `standards.yml` calls the workflow instead of an inline job.

Gates: markdownlint clean on the 8 changed Markdown files, `actionlint` clean, `plans.test.mjs` and `ask.test.mjs` green, `plans.mjs check` OK here and in privaticai.

### Notes

- Downstream: a consumer whose Markdown names an artifact's old folder fails its full `check` after `npx skills update task-plans`. The fix is mechanical: the message gives the current path. privaticai had one such path, in an artifact that quoted it on purpose, and it was reworded.
- Downstream: consumers do not get the `task-plans` CI job until they add it to `standards.yml`; the refresh prompt now reports its absence. privaticai's job calls the workflow, so its CI fails until this change is on `main`.
- Only Markdown is scanned. Artifact paths in code comments or YAML are not checked; a grep of privaticai found none.
- A path to an artifact in another repository is never checked: the script cannot see it. Cite such an artifact by its file name, which does not change on a move.
- After the push, privaticai's `format:check` failed on the vendored `plans.mjs`: the skill now ships a script, and Prettier checked it. `AGENTS-init.md` step 1 now tells consumers to put `.agents/skills/` in each formatter's ignore file; a formatter that rewrites it breaks `skills-drift`. Consumers that run Prettier and have not done this fail `format:check` after `npx skills update`.
- Not part of this task, fixed in the same pass: this repository's `markdownlint` CI job failed on every push since 2026-11-30 because `profile/README.md` disabled only MD033, while `AGENTS.md` says it also suppresses emphasis-as-heading. It now disables MD036 too.
