---
created: 2026-12-17 22:10
created_by: '[AI: Copilot SDK]'
summary: 'Review of the task-plans skill: add a list/create/check script and remove the hand-kept index'
edits:
  - date: 2026-12-17 22:30
    author: '[AI: Copilot SDK]'
issue:
pr:
---

## Context

The user asked how to improve and simplify [`skills/task-plans/SKILL.md`](../../../skills/task-plans/SKILL.md), and whether a script that lists `todo`, `doing` and `done` artifacts in brief is a good idea.

Evidence comes from the skill itself (176 lines) and from the 40 artifacts in two repositories that use it: this repository and `web3web4/privaticai`.

## Plan

- [x] Read the skill, this repository's `AGENTS.md`, `skills-drift.yml`, the adoption templates that name the skill.
- [x] Survey the real artifacts: frontmatter, titles, status lines, `Outcome`, `edits`, copied checklist, `backlog.md`, `scratch.md`.
- [x] Answer the script question and list the simplifications, each with the evidence behind it.

## Rationale

### What the artifacts show

| Observation | Count / location | What it means |
| --- | --- | --- |
| Artifacts with an H1 title | 9 of 40 | The template has no title or summary field. A brief listing today can only show the filename slug. |
| Artifacts with no frontmatter | 2 of 40 (privaticai) | Nothing checks the template. Drift is silent. |
| Body says `**Status**: Doing` while the file is in `done/` | 1 (privaticai `2026-12-11-0047-two-language-conversation.md`) | A status written inside the file goes stale. The folder is the only reliable status. |
| `done/` artifacts with `## Outcome` | 36 of 38 | Mostly followed. Two exceptions nobody noticed. |
| `edits:` used | 20 of 40 | Used, so keep it. |
| Procedure 3 checklist copied into a `Plan` | 8 of 40 | Rarely copied. This repository's `AGENTS.md` replaces it entirely. |
| Artifact index in `backlog.md` | Empty in both repositories | privaticai spends a full paragraph explaining why its index is empty. The index is overhead with no reader. |
| `todo/deferred/` | Empty in both repositories | Rule with no use so far. |

### The script: yes, with two conditions

A list script is a good idea. It fixes three real problems:

1. **It replaces the hand-kept artifact index in `backlog.md`.** Procedure 1 step 7, Procedure 2 step 5 and the `backlog.md` table row exist only to keep that index current. A script reads the folders, so the index can never be stale. Three rules disappear.
2. **It removes the "scan versus lookup" confusion.** Procedure 0 says "never scan `task-plans/`", then needs a second paragraph to say that listing `doing/` is allowed. One rule replaces both: "Run the list script to check state. Never choose work from it on your own."
3. **It makes the "continues earlier work" row useful.** Today the agent must stop and ask with no options. With the script, it can show the user the `doing/` list and ask "which one?". The user still decides.

The two conditions:

- **Add a one-line `summary:` field to the frontmatter.** Without it, the brief view is a list of slugs. Fallback for existing files: the H1, then the first sentence of `## Context`. No migration of old artifacts is needed.
- **Zero dependencies, `.mjs`, Node only.** `npx skills` already requires Node, so every consumer has it. `local-llm-delegation/scripts/ask.mjs` is the precedent. `skills-drift.yml` already compares the whole skill folder, so the script is covered by the same check.

Proposed interface (one file, `skills/task-plans/scripts/plans.mjs`, roughly 100 lines):

```sh
node .agents/skills/task-plans/scripts/plans.mjs              # todo + doing, one line each
node .agents/skills/task-plans/scripts/plans.mjs done -n 10   # the last 10 finished
node .agents/skills/task-plans/scripts/plans.mjs --check      # template conformance, exit 1 on problems
```

Output line: `doing  analysis  2026-12-07 10:12  deploy-online-bring-your-own-local-ai — <summary>`.

`--check` turns prose rules into a mechanical test. It reports: missing frontmatter, a filename that does not match `YYYY-MM-DD-HHmm-slug.md`, a file outside a known status or category folder, a `done/` file without `## Outcome`, a `**Status**:` line in the body, and the same slug in two folders. On today's data it would catch the 2 missing frontmatters, the 2 missing outcomes and the stale status line.

Optional third command, `new <category> <slug>`: it runs the timestamp, names the file and writes the template. That removes Procedure 1 steps 3 to 5. Add it only if the first two prove useful; it is the least necessary part.

### Simplifications to the skill text

Ordered by value.

1. **Drop the artifact index from `backlog.md`.** The script replaces it. `backlog.md` stays as the project's ordered work list, which the project owns. Removes Procedure 1 step 7, Procedure 2 step 5 and one table row.
2. **Merge the two "never scan" paragraphs into one rule** that names the script (see above).
3. **Say once that the folder is the status.** Add: "Never write a status inside the file." This prevents the stale `Status: Doing` case.
4. **Use `mv`, not `git mv`.** `git mv` stages the change. Consumers' `AGENTS.md` (privaticai, this repository) forbid staging without approval, so the skill currently suggests a command the projects forbid.
5. **Move the Procedure 3 checklist out of the skill.** It assumes code, needs a paragraph to say when not to use it, is copied in only 8 of 40 artifacts, and this repository replaces it. Put the seven bullets into `adoption/templates/AGENTS-template.md` under `Development Rules` as the default. Procedure 3 then shrinks to: "Apply `AGENTS.md` → `Development Rules`. Check off `Plan` items as they finish. Record deviations when they happen."
6. **Shorten Procedure 4 from eight steps to five.** Merge "Plan versus implementation" with "Deferred work" (both edit `Plan` and `Notes`). Merge "Metadata" into "Outcome". Delete the trailing quote `> Move the artifact to done/ after verification.`, which repeats step 8.
7. **Delete the "Project detail files" section.** It says that nothing in the skill depends on it.
8. **Decide on `todo/deferred/`.** Empty in both repositories. Either drop it, or keep it as one line. It does not need a table row.
9. **Replace the two wide tables with lists.** The routing table and the status table are 200+ characters per row. Lists are easier to read for people and cheaper for agents.
10. **Shorten the `description` frontmatter.** It lists eight triggers. Agents load it on every turn to decide relevance. Two sentences are enough.

Expected result: about 100 lines instead of 176, plus one script.

### Constraints for whoever implements this

- **Every `SKILL.md` change fails `skills-drift` in every consumer** until it runs `npx skills update`. Ship all changes in one release, not one at a time.
- **Keep the name "Procedure 0".** `adoption/templates/AGENTS-template.md` line 55, this repository's `AGENTS.md` line 54, and each consumer's `AGENTS.md` refer to it by name. Renaming it needs the template, this repository and every consumer changed together.
- **Dropping the index changes consumer `AGENTS.md` files.** privaticai's `AGENTS.md` says "`backlog.md` is both the ordered work list and the index". The template and `AGENTS-init.md` (which creates `backlog.md` and `todo/deferred`) need the matching change, and the adoption prompts must be checked (three-file rule in `AGENTS.md`).
- **Moving the checklist to the template** means existing consumers lose it on update unless their `AGENTS.md` already has its own quality rules. Name this in the commit message.
- **The script needs a test outside `skills/`**, like `engineering-standards/local-llm/ask.test.mjs`, because consumers receive everything inside the skill folder.

---

## Outcome

Recommendation: build the list script with `--check`, add a `summary:` frontmatter field, and apply simplifications 1 to 7 in the same release. Items 8 to 10 are low risk and can go in the same change. The user chose to implement all of it. The work and a second review are recorded in [`2026-12-17-2225-task-plans-script-and-simplification.md`](../features/2026-12-17-2225-task-plans-script-and-simplification.md).

### Notes

- Open question for the user: keep `todo/deferred/`, or drop it (item 8)?
- Open question for the user: include the `new` command now, or only `list` and `--check`?
