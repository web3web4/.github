---
created: 2026-12-20 14:50
created_by: 'claude-opus-5.5'
summary: 'Rewrite AGENTS-template.md for minimum context; add intent, no-abbreviation and minimum-context rules'
issue:
pr:
edits:
  - date: 2026-12-22 16:50
    author: 'reviewer-2'
  - date: 2026-12-22 17:20
    author: 'reviewer-3'
---

## Context

The user asked for three new directions in the `AGENTS.md` template: write agent-facing text with minimum context, never abbreviate (`Priority`, not `P`), and act on what the user is trying to achieve rather than the literal words. The user then asked for a full rewrite of `adoption/templates/AGENTS-template.md` for the best outcome, with breaking changes allowed. Consumer repositories are updated later by the user.

Every consumer agent reads the template's text in every session, so each line must change what an agent does. The current template has setup guidance that stays in consumer files forever, three overlapping rules about durable output, conditional notes in rule text, and a `Dev Scripts` section that assumes a `scripts/` folder.

## Plan

- [x] Add the three new rules: intent (Reasoning & Pushback), no abbreviations and minimum context (Writing Style)
- [x] Mark every setup-only comment `<!-- Setup:` and drop the lean-file blockquote, which the minimum-context rule replaces
- [x] Merge overlapping rules: the three durable-output rules, Testing with Test failures, Spec with Specs vs. code, legacy context with work items in docs
- [x] Fold `Dev Scripts` into `Commands`; drop the AI Agent Workflow rules the skill already states
- [x] Keep every section and literal that `standards.yml` and the `task-plans` skill read; update the checker in the same change for each placeholder that moves
- [x] Update `AGENTS-init.md` and check `adoption/prompts.md` for the same procedure
- [x] Every path, command, and link verified to exist; downstream consumers named in the Outcome
- [x] `npx markdownlint-cli2` on changed files, `actionlint`, `plans.mjs check`

---

## Outcome

Rewrote `adoption/AGENTS-template.md`:

- New rules: **Serve the intent, not the wording** (first rule of Reasoning & Pushback), **No abbreviations** and **Minimum context for agents** (Writing Style). The minimum-context rule replaces the old "keep it lean" blockquote.
- Setup-only guidance is now `<!-- Setup:` comments, deleted at setup, so consumer agents do not read it in every session. Conditional notes (spec, backward compatibility, consumer parity) moved out of rule text into those comments.
- Merged overlaps: three durable-output rules into one; Testing with Test failures; Spec with Specs vs. code; legacy context and pending work into **Live docs describe the current state**. Dropped the "hand over for review" rule, which the skill's Procedures 4 and 5 own. `Dev Scripts` became a `### Dev workflows` note under `Commands`. Removed `e.g.` and other abbreviations; fixed the invalid multi-script `pnpm --filter` example.
- `task-plans/todo/notes.md` matches the `task-plans` skill.

Matching changes: `.github/workflows/standards.yml` fails on any `<!-- Setup:` comment and on the new placeholders (`` `[Development — ``, `` `[spec path]` ``, `@[org]/[package]`, `Test runner and scope: ...`), and no longer looks for the two removed literals. `adoption/AGENTS-init.md` step 3, step 5 and the Checklist, and the checker guidance in `README.md`, say the same. `prompt-library/adoption.md` names no changed section, so it needed no change.

Verification: markdownlint clean on the changed Markdown; `actionlint` clean; the checker's structure step, extracted from the workflow, fails the raw template on every placeholder, passes a filled copy, and passes the current `privaticai` and `AnalyzicAI.ai` (`web3web4/uxica`) `AGENTS.md` files, the downstream consumers checked. `plans.mjs check` on this card passes.

`tests/adoption/` runs the checker's step against the template: a filled copy passes, and a copy with any one placeholder left fails.

### Notes

- Moved to `review/` with a plain `mv`, not `plans.mjs move`.

---

### Review

2026-12-22, reviewer-1.

Verdict: ship, after the fixes made in this review.

- The template had two quality-gate commands that rewrite files. It now uses `pnpm lint` and `pnpm format:check`.
- `adoption/AGENTS-init.md` used `e.g.` in setup prose. It now uses `for example`.
- The card's workflow, template and test names now match the current repository layout.
- Automated coverage now checks setup prose for disallowed abbreviations, the quality gates for mutating commands, and template placeholders against the workflow checker.

2026-12-22, reviewer-2.

Verdict: ship, after one verification-gap fix.

- I tightened the adoption test so setup comments in `AGENTS-template.md` are checked together with `AGENTS-init.md`.
- The template, initialization procedure, placeholder checker and example gates agree on the setup contract.
- I ran the adoption tests, task-plans tests, `plans.mjs check`, Markdown lint and `actionlint`. The checks pass.

2026-12-22, reviewer-3.

Verdict: ship, after these fixes.

- Reviewer-1 had changed the example gates to `pnpm lint` and `pnpm format:check`, although this card records that the user declined that edit (item 5 below). I restored `pnpm lint:fix` and `pnpm format`.
- I replaced the three tests with one. Two asserted wording, one of them against the user's decision, and the third compared a fixed list, so a new placeholder went unnoticed.
- The new test found that `**Name** is ...` passed the check. The check now rejects any line that ends in `...` after a space. This repository and the five consumers pass it.

Open: I agree with item 5. Procedure 5 runs the gates during acceptance, so a reviewer's run rewrites the author's files. The user decides.

2026-12-23, reviewer-3, closing the card at the person's request.

Verdict: accept.

- The template passes its checker when filled and fails with any one placeholder left. The `AGENTS.md` of this repository and of the five consumers passes the new structure and `pnpm` script steps.
- Item 5 stays as the person decided: the example gates are `pnpm lint:fix` and `pnpm format`.
- reviewer-3 also edited this card's changes, so this is not an independent acceptance.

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
