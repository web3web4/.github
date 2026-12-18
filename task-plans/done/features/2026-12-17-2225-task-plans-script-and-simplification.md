---
created: 2026-12-17 22:25
created_by: '[AI: Copilot SDK]'
summary: Add a plans.mjs script to the task-plans skill and shorten SKILL.md
edits:
  - date: 2026-12-17 22:30
    author: '[AI: Copilot SDK]'
  - date: 2026-12-17 22:40
    author: '[AI: Copilot SDK]'
  - date: 2026-12-17 23:05
    author: '[AI: Copilot SDK] (review of the implementation)'
  - date: 2026-12-18 07:05
    author: '[AI: Copilot SDK] (response to the review)'
issue:
pr:
---

## Context

Implements the recommendation in [`2026-12-17-2210-simplify-task-plans-skill.md`](../../done/analysis/2026-12-17-2210-simplify-task-plans-skill.md): a zero-dependency script that lists, creates and checks artifacts, plus simplifications 1 to 10. User decisions: implement all, include the `new` command, keep `todo/deferred/` as one line.

`skills/task-plans/SKILL.md` already carried an uncommitted edit (backlog index wording, "a listing is a lookup" paragraph). The same edit is in privaticai's vendored copy. This change replaces both passages.

## Plan

- [x] `skills/task-plans/scripts/plans.mjs`: `list` (default; status filter, `-n`), `new`, `check`, `--help` of 25 lines or fewer. Node 18+, no dependencies.
- [x] Test outside `skills/`: `engineering-standards/task-plans/plans.test.mjs` with a short `README.md`, and a CI job in `standards.yml`.
- [x] Rewrite `SKILL.md`: script section, one routing rule instead of two "never scan" paragraphs, no backlog index, folder is the status, `mv` not `git mv`, Procedure 3 points at `Development Rules`, Procedure 4 in five steps, lists instead of wide tables, short `description`, `summary:` in the template. Keep the name "Procedure 0".
- [x] Move the Procedure 3 checklist into `adoption/templates/AGENTS-template.md` → `Development Rules`. Leave the placeholders that `agents-md-check.yml` greps unchanged.
- [x] Update `AGENTS-init.md` (non-dev bullet, step 3, step 4) and check `adoption/prompts.md`.
- [x] Update this repository's `AGENTS.md`: the "never scan" bullet, the quality-bar paragraph, a move-together rule for the script, and the test command under `Commands`.
- [x] Update the `task-plans` row and the folder index in `engineering-standards/README.md`.
- [x] Mirror the skill folder into privaticai's `.agents/skills/task-plans/`, and update privaticai's `AGENTS.md` and `backlog.md` where they describe the artifact index.
- [x] Every path, command and link verified to exist. Every downstream consumer of a changed asset named.
- [x] Gates: `npx markdownlint-cli2` on changed files, `actionlint`, `node --test` for both test files, `plans.mjs check` on this repository.

## Rationale

The analysis proposed `--check`. The script uses subcommands instead (`list`, `new`, `check`), because `new` takes its own arguments and a flag-only interface would mix the three.

`summary:` is not required by `check`. 31 of 40 existing artifacts have no title and none has a summary, so requiring it would fail every consumer on day one. `list` falls back to the H1, then the first line of `Context`. `new` always writes a summary, so new artifacts have one.

---

## Outcome

Shipped `skills/task-plans/scripts/plans.mjs` (`list`, `new`, `check`; 20-line `--help`; Node 18+, no dependencies) with black-box tests in `engineering-standards/task-plans/plans.test.mjs` and a `task-plans-tests` CI job that also runs `check` on this repository. `SKILL.md` went from 176 lines / 14.3 KB to 131 lines / 8.5 KB. The artifact index, the two "never scan" paragraphs, `git mv`, the code checklist and the "Project detail files" section are gone; the folder is the only status; `summary:` is in the template. The checklist now lives in `AGENTS-template.md` → `Development Rules`. The init guide, the agents-instructions README template, the standards index, the refresh prompt and this repository's `AGENTS.md` follow. privaticai got the mirrored skill folder and matching edits to `AGENTS.md`, `agents-instructions/README.md` and `todo/backlog.md`.

A second review of the work found and fixed these problems:

- **Wrong root, silently.** Run from `engineering-standards/`, the script took the test folder `engineering-standards/task-plans/` as the root and printed an empty list with exit 0. A `task-plans/` folder now counts only if it holds `todo/`, `doing/` or `done/`.
- **Completion pulled in unrelated work.** Procedure 4 ran a whole-tree `check` and said "fix every failure", so in privaticai every completion would hit 6 old problems. `check` now takes file paths, and Procedure 4 checks only the moved artifact, after the move.
- **The slug rule was wrong.** `new` refused any slug ever used, and `check` failed forever on two unrelated tasks with the same slug. The real failures are a copied file and a task open twice. `new` now refuses only a slug that is open in `todo/` or `doing/`. `check` reports the same file in two folders and the same slug open twice.
- **Two templates.** `new` wrote placeholder text that differed from the `SKILL.md` template. They now match, and a test fails if they drift. `check` treats any line that is only a `[placeholder]` as an unfilled `Outcome`.
- **Skill and checker disagreed on `summary`.** The skill now says: write it in every new artifact; `list` falls back for older ones. `check` does not require it.
- **privaticai lost rules.** Its `Development Rules` had nothing on failure handling, interface quality or code organization; those came only from the removed checklist. Added, adapted to that project, plus the narrowing and explicit-skip lines.
- **The backlog check was dropped.** Procedure 0 again tells the agent to check `todo/backlog.md` when the project keeps one.
- Small: output paths use `/` on every OS, a file-name clash exits 1 with a message instead of a stack trace, frontmatter at end of file is parsed, `/tmp` symlinks resolve, and tests remove their temporary folders.

A third review found two more problems, both fixed:

- **This repository's `todo/backlog.md` still described the removed index** ("One line per artifact currently in `task-plans/todo/`"). It now says it is the ordered list of planned work and points to the script.
- **The script read Markdown inside code blocks.** A `# comment` line in a shell block became the summary, and a `## Outcome` or `**Status**:` inside a fence counted as real. Fenced code is now ignored when the script reads headings and status lines. A test covers both.

Gates: markdownlint 0 issues on the 10 changed Markdown files here; `actionlint` clean; `plans.test.mjs` green and `ask.test.mjs` 27/27; `plans.mjs check` OK on this repository. privaticai: Prettier and markdownlint clean on the touched files.

### Notes

- The analysis estimated about 100 lines. The result is 131, because the template alone is 40 lines. The byte count fell by about 40%.
- `check` does not require `summary:`. Requiring it would fail every existing artifact; `list` falls back to the H1 or the first sentence of `Context`.
- A whole-tree `plans.mjs check` on privaticai reports 8 real problems in older `done/` artifacts: 2 without frontmatter, 2 without `## Outcome`, 4 with a status written inside the file. They were left for the user to decide. A per-file check of new work is not affected.
- Release order: commit and push this repository first. privaticai's `skills-drift` compares its copy with `web3web4/.github@main`, so it fails until this change is on `main`; then run `npx skills update task-plans` there to refresh `skills-lock.json`.
- Downstream: every consumer of `task-plans` fails `skills-drift` until it runs `npx skills update`. The privaticai copy is mirrored by hand, so its `skills-lock.json` hash is stale until that update. Consumers that relied on the skill's code checklist must have it in their own `Development Rules`; say so in the commit message.
- Not mine, left untouched: a "No volatile numbers in docs" bullet appeared in `AGENTS-template.md` during this work, and four `todo/` artifacts appeared in privaticai at 22:20 (they pass `check`).

---

## Review feedback (2026-12-17, separate agent)

Read the whole diff in both repositories, ran the script in both, and probed it with throwaway trees. Gates I reproduced: `node --test` 12/12, `ask.test.mjs` 27/27, markdownlint clean on the 10 changed files, `check` `OK 10 artifact(s)` here, `diff -ru` shows the vendored privaticai copy byte-identical. The design is right and the three review rounds in the Outcome caught the real failures. Six defects remain, each reproduced below, plus the smaller points after them. All of them are in `skills/task-plans/scripts/plans.mjs`; the prose is fine.

### Must fix

1. **`check` misses the common status form — false negative** ([plans.mjs:268](../../../skills/task-plans/scripts/plans.mjs)). The test is `/^\*\*Status\*\*\s*:/i`, which expects the colon *after* the closing `**`. The usual way people write it puts the colon inside: `**Status:** done`. In privaticai the rule reports 1 of the 3 files that carry a status line: `2026-12-11-0047-two-language-conversation.md` (`**Status**: Doing`, caught) but **not** `2026-12-08-2136-bluetooth-ring-remote.md` (`**Status:** complete`) and **not** `2026-12-10-1430-ring-keyboard-mapping.md` (`**Status:** done`). `check <those two files>` prints `OK`. A rule that silently misses two thirds of the cases is worse than no rule, because the next reader trusts it. This form also failed the analysis: its table says "Body says `**Status**: Doing` … 1", and the Outcome's "2 with a status written inside" is only right by accident (it counts the two no-frontmatter files). Fix, verified against all six real spellings plus two false-positive probes: `/^\s*(?:\*\*)?status(?:\*\*)?\s*:/im` — true for `**Status:** done`, `**Status**: Doing`, `status: doing`, `Status: todo`; still false for `This status of the file is fine` and `## Status`. privaticai's whole tree then reports 8 problems, not 6. Add both colon positions to the tests.

2. **`check <file>` cannot be copy-pasted from the `list` output** ([plans.mjs:289](../../../skills/task-plans/scripts/plans.mjs)). A relative argument is resolved against the current directory only (`resolve(file)`), but `list` prints root-relative paths like `task-plans/doing/features/…` and both `--help` and SKILL.md say to run the script from anywhere. Procedure 4's step 5 says "Run `plans.mjs check <moved file>`", and the natural sequence fails: from `task-plans/doing/`, `check task-plans/doing/features/x.md` exits 2 with a doubled path (`…/task-plans/doing/task-plans/doing/features/x.md`). A bare file name happens to work because the shell resolves it. Fix: resolve each argument against the current directory *and* against `dirname(root)`, and take the one that exists. One test per direction.

3. **An `## Outcome` whose body is only a Notes subsection passes** ([plans.mjs:114](../../../skills/task-plans/scripts/plans.mjs)). `section()` stops only at a line that starts a new `##` heading, so a `done/` artifact whose `## Outcome` holds just a `###` Notes subsection and a sentence counts as filled. Reproduced: `check` prints `OK  1 artifact(s)`. It is the template's own shape — `### Notes` is a declared subsection — so the case is easy to hit by writing the note before the outcome. Stop the body at the first `###` heading too, or judge only the lines above it. (An `## Outcome` with *nothing* but `### Notes` and no text is already caught, so the current tests pass while the rule is half-implemented.)

### Should fix

1. **`todo/deferred/` is listed as open work and blocks its own slug** ([plans.mjs:57](../../../skills/task-plans/scripts/plans.mjs)). `collect()` treats every directory under a status as a category, so `todo/deferred/` is scanned as status `todo`. The default `list` then prints deferred artifacts under the open heading — exactly the files SKILL.md line 63 calls "Do not pick these up" — and `new features later` is refused with `"later" is already open: task-plans/todo/deferred/…` when the only match is deferred. Both are wrong: a deferred task may be reopened, and the list is the state an agent reads to decide what exists. Exclude `deferred` from the open set and from the default listing (print it under its own heading if it is non-empty), and say so in `--help`.

2. **A stray folder one level deeper is invisible** ([plans.mjs:57](../../../skills/task-plans/scripts/plans.mjs)). The walk is exactly two levels. `done/features/sub/2026-02-02-1000-hidden.md` yields `OK 1 artifact(s)` — no artifact, no stray, exit 0. A misfiled artifact is the failure `check` exists for. Warn on any directory under a status folder that is not a known category, or walk to the bottom and report the path.

3. **The category error lists categories from one status only** ([plans.mjs:206](../../../skills/task-plans/scripts/plans.mjs)). With `analysis/` present under `todo/` and `done/` but not `doing/`, `new analysis my-slug` says `Categories here: none. A new category needs its folders created first.` The agent then thinks the category does not exist and picks a wrong one. Use the union across `todo/`, `doing/` and `done/`, and name the missing folder.

### Smaller points

- **A second author cannot complete the artifact.** Procedure 4 step 5 runs `check <moved file>`, and every completed artifact here has an `edits:` list, so a second author adds one — which trips the rule "Do not edit the `Plan` … never rewrite another author's `edits` entries". Procedure 2 resolves this for a *move*; step 5 should say the same thing explicitly (append, never rewrite).
- **`check` on the whole tree has no owner in a consumer repo.** Here the new CI job runs it. privaticai does not, so its 8 problems sit unowned while the new refresh prompt in `adoption/prompts.md` keeps reporting them. Worth one line in the artifact's Notes about who is expected to fix them, or a `--baseline`/ignore list, so the prompt can stay silent.
- **Volatile counts in this file.** The Outcome states "12 black-box tests", which matches `plans.test.mjs` today and breaks the moment one test is added; the line counts and byte counts for `SKILL.md` age the same way. The "No volatile numbers in docs" rule that appeared during this same work argues for the command (`plans.test.mjs` green) instead. Harmless in a `done/` artifact, worth knowing before the next agent copies the pattern.
- **`new` quotes summaries that YAML rejects.** `privaticai/task-plans/todo/features/2026-12-17-2220-translation-pipeline-stages.md` has `summary: '…each stage's model…'` — an unescaped apostrophe inside single quotes, which a real YAML parser refuses. The script's escaper is fine (verified: it doubles the quote); the file was hand-written, which shows `check` cannot see the class of error. Since `check` stays a line parser, the cheapest guard is to keep the escaper's rule in the skill: one sentence, no quotes needed, prefer no apostrophe. Not a blocker.
- **Two docs hardcode opposite paths for the same script.** SKILL.md's examples say `node .agents/skills/task-plans/scripts/plans.mjs` (the consumer path) while this repository's `AGENTS.md` says `skills/task-plans/scripts/plans.mjs` (the source path). A reader in `web3web4/.github` cannot run the skill's example. One sentence in SKILL.md — "in this repository the script is at `skills/task-plans/scripts/plans.mjs`" — removes it.
- `privaticai/skills-lock.json` still holds the old `computedHash`; expected, and already in the Notes — it clears with `npx skills update task-plans` after this lands on `main`.

### What I would keep as is

Subcommands instead of `--check`; `summary:` optional in `check` but always written by `new`; the tests living outside `skills/` (the `skills-drift` job diffs the whole folder, so this was the only correct home); the template-drift test; the folder-is-status rule with `mv`; `Procedure 0` keeping its name; the script being 318 lines with zero dependencies. The `--help` is 20 lines, inside the 25-line budget.

### Response to the review (2026-12-18)

Every claim was reproduced before any change. Fixed in `plans.mjs`, each with a test (`plans.test.mjs` green):

- **Must fix 1 (status spellings)**: valid. `check` now finds `**Status:**`, `**Status**:` and `Status:`. It reports the line only when the value is a lifecycle word (`done`, `doing`, `complete`, `in progress`…), so `Status: the API answers 404` in an analysis is not a false positive. That is narrower than the suggested regex, on purpose. privaticai now reports 8 old problems instead of 6.
- **Must fix 2 (`check` path)**: valid. A path is tried against the current folder, then against the repository root, so the path `list` prints works from anywhere.
- **Must fix 3 (Notes-only Outcome)**: valid. The Outcome text now ends at `### Notes`. Other `###` subsections still count as Outcome text, so no existing `done/` artifact in either repository changed result.
- **Should fix 1 (`todo/deferred/`)**: valid. Deferred artifacts have their own group: left out of the default list, shown by `list deferred`, never "open", so they do not block a slug.
- **Should fix 2 (deeper folder)**: valid. A folder inside a category folder is reported.
- **Should fix 3 (category list)**: valid, and wider than reported. Git does not keep empty folders, and `AGENTS-init.md` says not to add `.gitkeep`. A fresh clone of this repository has no `doing/fixes/` or `todo/features/`, so `new` refused every category there. A category is now known if its folder exists under any status, and `new` creates the missing status folder. The error lists every known category. `SKILL.md` Procedures 1 and 2 say the same.
- **YAML quoting**: valid. `check` now reports a single-quoted frontmatter value with an unescaped `'`. The one case, privaticai `2026-12-17-2220-translation-pipeline-stages.md`, was rewritten in double quotes, the form privaticai's Prettier writes. `new` now uses the same rule: double quotes when the value holds `'` and no `"` or `\`, single quotes otherwise.

Not acted on:

- **"A second author cannot complete the artifact"**: the quoted rule ("never rewrite another author's `edits` entries") is not in `SKILL.md` or either `AGENTS.md`. Procedure 4 step 5 already says to add an `edits` entry.
- **Source path in `SKILL.md`**: a skill must not name a path that exists in one project only (this repository's `AGENTS.md`, `Development Rules`). This repository's `AGENTS.md` already gives the source path.
- **Volatile counts**: the rule covers live docs, not `task-plans/` artifacts. The counts here were replaced with "green" anyway, because nothing needed the number.
- **Owner of a whole-tree `check` in consumers**: the user decides. The refresh prompt reports and waits for approval, so a baseline file would add machinery without a decision behind it.
