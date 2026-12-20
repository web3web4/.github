---
created: 2026-12-20 14:50
created_by: 'claude-opus-5.5'
summary: 'Rewrite AGENTS-template.md for minimum context; add intent, no-abbreviation and minimum-context rules'
issue:
pr:
---

## Context

The user asked for three new directions in the `AGENTS.md` template: write agent-facing text with minimum context, never abbreviate (`Priority`, not `P`), and act on what the user is trying to achieve rather than the literal words. The user then asked for a full rewrite of `adoption/templates/AGENTS-template.md` for the best outcome, with breaking changes allowed. Consumer repositories are updated later by the user.

Every consumer agent reads the template's text in every session, so each line must change what an agent does. The current template has setup guidance that stays in consumer files forever, three overlapping rules about durable output, conditional notes in rule text, and a `Dev Scripts` section that assumes a `scripts/` folder.

## Plan

- [x] Add the three new rules: intent (Reasoning & Pushback), no abbreviations and minimum context (Writing Style)
- [x] Mark every setup-only comment `<!-- Setup:` and drop the lean-file blockquote, which the minimum-context rule replaces
- [x] Merge overlapping rules: the three durable-output rules, Testing with Test failures, Spec with Specs vs. code, legacy context with work items in docs
- [x] Fold `Dev Scripts` into `Commands`; drop the AI Agent Workflow rules the skill already states
- [x] Keep every section and literal that `agents-md-check.yml` and the `task-plans` skill read; update the checker in the same change for each placeholder that moves
- [x] Update `AGENTS-init.md` and check `adoption/prompts.md` for the same procedure
- [x] Every path, command, and link verified to exist; downstream consumers named in the Outcome
- [x] `npx markdownlint-cli2` on changed files, `actionlint`, `plans.mjs check`

---

## Outcome

Rewrote `engineering-standards/adoption/templates/AGENTS-template.md`:

- New rules: **Serve the intent, not the wording** (first rule of Reasoning & Pushback), **No abbreviations** and **Minimum context for agents** (Writing Style). The minimum-context rule replaces the old "keep it lean" blockquote.
- Setup-only guidance is now `<!-- Setup:` comments, deleted at setup, so consumer agents do not read it in every session. Conditional notes (spec, backward compatibility, consumer parity) moved out of rule text into those comments.
- Merged overlaps: three durable-output rules into one; Testing with Test failures; Spec with Specs vs. code; legacy context and pending work into **Live docs describe the current state**. Dropped the "hand over for review" rule, which the skill's Procedures 4 and 5 own. `Dev Scripts` became a `### Dev workflows` note under `Commands`. Removed `e.g.` and other abbreviations; fixed the invalid multi-script `pnpm --filter` example.
- `notes.md` matches the working-tree skill, which renames `scratch.md`.

Matching changes: `.github/workflows/agents-md-check.yml` fails on any `<!-- Setup:` comment and on the new placeholders (`` `[Development — ``, `` `[spec path]` ``, `@[org]/[package]`, `Test runner and scope: ...`), and no longer looks for the two removed literals. `AGENTS-init.md` step 3, step 5 and the Checklist, and the checker line in `engineering-standards/README.md`, say the same. `adoption/prompts.md` names no changed section, so it needed no change.

Verification: markdownlint clean on the changed Markdown; `actionlint` clean; the checker's structure step, extracted from the workflow, fails the raw template on every placeholder, passes a filled copy, and passes the current `privaticai` and `AnalyzicAI.ai` (`web3web4/uxica`) `AGENTS.md` files, the downstream consumers checked. `plans.mjs check` on this card passes; the full `check` fails on `task-plans/todo/scratch.md`, caused by the concurrent `scratch.md` → `notes.md` rename in the working tree, not by this change.

### Notes

- Moved to `review/` with a plain `mv`, not `plans.mjs move`: the working tree is mid-migration from `board.jsonl` to `board.json`, and writing board state now would collide with it. The `board.json` and `notes.md` that this card's first `plans.mjs` calls created were deleted for the same reason.

### Suggested follow-up edits

Applied 1 to 4 after the user's decision; 5 was declined to keep one fix pass. Item 1 was changed: the user kept "Fact-based, not agreeable" as its own rule, so the two rules now split the triggers. "Serve the intent" covers a request that misses its goal or has a better solution; "Fact-based" covers a wrong assumption or a convention conflict and asks for the evidence. Item 2 became `prompt-library/pr-creation-data.md`, listed in the library README.

1. **Merge two overlapping pushback rules.** "Serve the intent" now says to raise a better way and recommend an alternative. "Fact-based, not agreeable" says the same for a wrong assumption or a convention conflict. Fold the second into the first as one more trigger: the request rests on a wrong assumption or conflicts with the project's conventions or architecture. Keep "Verify plans before you follow them", which covers documents, not requests.
2. **Move "New PR Creation Data" out of the template.** It is eight lines that every agent reads in every session, for a request that is rare. Move it to `prompt-library/` as a prompt the user pastes when needed, and keep one line in `## Git` only if a project wants it.
3. **Fold `## Architecture & Stack` into "Documentation location".** It is one sentence under its own heading. One sub-bullet does the same: "`agents-instructions/architecture-reference.md`: read it only when a task involves stack choices, a new dependency, or architecture." The checker does not require the section.
4. **Group Writing Style by scope.** Sentence rules first (Plain English, Direct sentences, No abbreviations, Zero filler), then document rules (Minimum context for agents, Durable output lives in a file, Copyable text in code blocks). Today "No abbreviations" splits the sentence rules.
5. **Use check commands as the example gates.** `pnpm lint:fix` and `pnpm format` write files. A gate that rewrites files during review hides what changed. Use `pnpm lint` and `pnpm format:check` in the example, and leave the fixing commands to the agent's judgment.

Considered and rejected:

- Moving Reasoning & Pushback and Writing Style above Development Rules. An agent reads the whole file, and project facts first give the later rules their context.
- Merging `## Project Status` and `## Project Type` into the overview. Each is short, and the checker requires both headings. The saving does not justify changing the checker's contract.
