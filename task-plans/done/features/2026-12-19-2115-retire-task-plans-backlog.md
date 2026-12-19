---
created: 2026-12-19 21:15
created_by: 'Copilot SDK in VS Code (Claude Opus 5)'
summary: "Retire todo/backlog.md: plans.mjs is the agent's list, board.mjs the person's"
issue:
pr:
---

## Context

`todo/backlog.md` duplicated what the two scripts already give: an agent lists the work with
`plans.mjs`, a person sees it on `board.mjs`. The file still told agents to go looking for it in
Procedure 0, and `plans.mjs` still exempted the name from its stray check, which kept a deprecated
file alive in every consumer. Removing the name also means a leftover `backlog.md` is now reported
as a stray, so this change and the consumer deletions ship together.

## Plan

- [x] `plans.mjs`: drop `backlog.md` from `PROJECT_FILES`.
- [x] `SKILL.md`: remove both `todo/backlog.md` passages; state the split (agent → `plans.mjs`,
      person → `board.mjs`); `todo/scratch.md` is the only project file the skill names.
- [x] `engineering-standards/task-plans/plans.test.mjs`: re-point the ignore / stray / stale-path
      tests, and add a case for a leftover `backlog.md`.
- [x] `adoption/templates/AGENTS-init.md`: stop creating `todo/backlog.md`; check
      `AGENTS-template.md` and `adoption/prompts.md` for the same wording.
- [x] Delete this repository's `task-plans/todo/backlog.md`.
- [x] Note the board in `AGENTS.md` → `Commands` so an agent knows it is not a gate to run.
- [x] `node --test engineering-standards/task-plans/*.test.mjs`, `plans.mjs check`,
      markdownlint on the changed Markdown.

---

## Outcome

`todo/backlog.md` is gone from the standard and from both consumers. The work list has one owner
per audience: an agent runs `plans.mjs`, a person opens `board.mjs`.

In this repository: `plans.mjs` lists only `todo/scratch.md` as a project file, so a leftover
`backlog.md` is reported as a stray; `SKILL.md` lost both passages and gained the fixed split in
the board paragraph plus the rule that an agent never moves an artifact because of what the board
shows; the adoption template stops creating the file; `AGENTS.md` → `Commands` notes that the board
is not a gate and an agent never runs it; `task-plans/todo/backlog.md` is deleted.

`SKILL.md` now states that scratch entries are appended at the end so the newest is last, which is
what `board.mjs` already assumes when it reverses the file before applying its cap.

Consumers `web3web4/privaticai` and `web3web4/AnalyzicAI.ai` were re-vendored from this branch
(vendored copy byte-identical, `skills-lock.json` hash refreshed for both) and their docs re-pointed:
privaticai folded its ordered backlog into `todo/scratch.md` as a `## Ordered next work` block whose
items carry `[P0]`…`[P3]` tags, and deleted the file; AnalyzicAI.ai's backlog was a pure index of
existing artifacts and was deleted outright. Both gained a `board` script. No live document in either
repo names `backlog.md`; the `done/` artifacts keep theirs as history.

### Notes

- `plans.mjs` uses `const` where a `let` was never reassigned: `privaticai` runs `eslint .` over the
  whole repo including `.agents/skills/`, and the vendored script must survive the consumer's lint.
- Consumers' `skills-lock.json` `commit` fields still name the last published commit of the skill.
  The drift workflow diffs against upstream `main` by content, so both go green only once these
  edits are merged there — git stays with the user.
- `privaticai`'s ordered block sits at the top of `scratch.md`, so on the board it lands at the
  bottom of the pile and the 300-entry cap falls on it first. Readable ordering in the file won over
  board ordering; the filter box matches scratch text, so typing `[P` shows only that block.
- `node --test engineering-standards/task-plans/*.test.mjs` green, `plans.mjs check` reports
  `OK 13 artifact(s)`, markdownlint clean on the changed Markdown. Consumers: `plans.mjs check`
  `OK 46 artifact(s)` (privaticai) and `OK 25 artifact(s)` (AnalyzicAI.ai), markdownlint 0 issues
  and Prettier clean on every touched file.
