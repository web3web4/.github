---
created: 2026-12-22 15:46
created_by: 'Copilot (Copilot SDK in VS Code)'
summary: 'One layout, one index, one rule per thing: mirror skills in docs/ and tests/, all prompts in prompt-library/'
issue:
pr:
edits:
  - date: 2026-12-23 04:45
    author: 'reviewer-3'
---

## Context

The user asked for the best unification of file names, contents and locations, with no regard for repositories that use this one today. The layout has grown unevenly: `engineering-standards/` mixes adoption files, conventions and the docs and tests of skills; two READMEs index the same folders; prompts sit in three places; each skill keeps its docs and tests in its own way.

## Plan

- [x] Mirror each skill by name: its docs in `docs/<skill>/`, its tests in `tests/<skill>/`, and how to change it in `docs/<skill>/MAINTAINING.md`.
- [x] Put adoption files in `adoption/` and conventions in `conventions/`; remove `engineering-standards/`.
- [x] Put every prompt a person pastes in `prompt-library/`.
- [x] One index: merge the two READMEs into the root `README.md`.
- [x] Remove duplicated content: skill boilerplate, template index files, repeated explanations.
- [x] Name a handoff prompt file the way an artifact is named.
- [x] Update `AGENTS.md`, workflows, script comments and help text to the new paths. Consumers affected: every repository that links to `engineering-standards/`, vendors a skill, or copied a template.
- [x] Gates from `AGENTS.md`, a link check, and a search for old paths.
- [x] Replace the rules that protect other repositories with: ask whether a breaking change is expected
- [x] Merge the three reusable workflows and actionlint into one, and test its steps locally
- [x] Review all changes; move rules that apply to every skill to one place

---

## Outcome

The layout follows one rule per kind of file. `README.md` is the only index, `AGENTS.md` states the rules, and `docs/MAINTAINING.md` holds what all skills share. Repositories call one workflow, `standards.yml`, with no inputs; `ci.yml` calls it for this repository.

Verified: the skill tests, `markdownlint-cli2` on all Markdown, `actionlint`, `plans.mjs check`, a link and anchor check that includes `github.com` links into this repository, and a search for old paths outside `task-plans/`. The `run:` blocks of `standards.yml` were run locally in scratch consumer projects, passing and failing cases, with the clone URL pointed at a local copy. Fresh agents given only `AGENTS.md` found the right files for a skill change and a new prompt, and asked before a breaking change.

### Notes

- Not verified: the workflows have not run on GitHub.
- Consumers' CI fails after the push until each replaces its `standards.yml` with the one-job file of AGENTS-init step 5 and runs `npx skills update`. Links into `engineering-standards/` break.
- The merged check compares the skills that `skills-lock.json` records. It no longer requires `prompt-authoring-guide` to be installed.
- Found by the local cases and fixed: a `package.json` with no `pnpm` command under `Commands` failed with no message.
- Found by the review and fixed: the prompt authoring guide forced a plan request even when the user wanted none, and the adoption prompts did not say which repository holds `AGENTS-init.md`.
- Older cards and ticked plan steps still name old paths, as history.
- A consumer that has a `task-plans/board.json` also converts it when it updates the skill (the kanban card).

### Review

2026-12-23, reviewer-3, at the person's request.

Verdict: accept, after one fix.

- Checked: the diff of the workflows, adoption files, docs, prompt library and skills; every local link and anchor; a search for old paths; the structure and `pnpm` script steps of `standards.yml` against this repository and the five consumers; its drift step against a local stand-in, passing and failing; `actionlint` and markdownlint.
- Fixed: the review prompt still said the board keeps a reviewer from its own cards by name. It compares session ids.
- What breaks on push: all five consumers call the three removed workflows, so their CI fails until each replaces its `standards.yml`.
- Parked in `task-plans/todo/notes.md`: a fresh clone of a newly adopted repository has no empty category folders.
- Not checked: the workflows on GitHub.
