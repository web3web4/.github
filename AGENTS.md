# web3web4/.github - Context for AI Agents

## Project Overview

**web3web4/.github** is the organization's shared standards repository. Nothing here runs as a service; everything here is consumed by other repositories. The only code is the scripts that ship inside the skills.

- **adoption/** - What a repository copies to adopt the standards: the setup procedure and the `AGENTS.md` template.
- **conventions/** - One-rule conventions.
- **skills/** - Agent skills published through the [`skills` CLI](https://github.com/vercel-labs/skills) and vendored into `.agents/skills/`. `local-llm-delegation` is optional.
- **docs/**, **tests/** - One folder per skill, named like the skill. `tests/adoption/` checks the `AGENTS.md` template against `standards.yml`.
- **prompt-library/** - Every prompt a person pastes into an agent or a chat.
- **.github/workflows/** - `standards.yml`, the reusable workflow that consuming repos call, and `ci.yml`, this repository's own.
- **profile/README.md** - The organization profile page GitHub renders at `github.com/web3web4`.
- **task-plans/** - This repository's own work artifacts.

## Project Status

Active. The standards are in use across several organization repositories, which call the reusable workflow at `@main`.

## Project Type

`Documentation and shared engineering assets`

## Development Rules

Every file under `adoption/`, `conventions/`, `skills/`, and `.github/workflows/` is a shipped asset: other repositories copy, install, or call it.

- **Breaking changes**: Before a change that would break a repository using this one (a renamed path, command, input, or variable, a changed file format, a check that fails existing files), ask whether a breaking change is expected. If it is, make the cleanest change and say in the commit message what breaks. If it is not, stay compatible.
- **The template and its checker move together**: `standards.yml` greps `AGENTS.md` for literal placeholder strings and required section headings shipped by `adoption/AGENTS-template.md`. Renaming a section or rewording a placeholder in the template without updating the workflow lets unfilled repos pass, and renaming one in the workflow without the template fails healthy repos. Change both, in the same commit.
- **The adoption path is three files, not one**: `adoption/AGENTS-template.md`, `adoption/AGENTS-init.md`, and `prompt-library/adoption.md` describe the same procedure to three audiences. A change to any one of them needs the other two checked.
- **Template naming**: Template files keep the filename they will have at their destination, so the copy step is obvious. `AGENTS.md` is the single exception and ships as `AGENTS-template.md`, because agent tools load `AGENTS.md` by name from the nearest directory upward — a file with that name under `adoption/` would silently govern any agent editing this repo. No other file may use that name in any letter case, since macOS treats `agents.md` as `AGENTS.md`.
- **Prompts**: Every prompt a person pastes lives in `prompt-library/`. A prompt that hands one task to an agent belongs in the target repo's `task-plans/others/prompts/` (`prompt-authoring-guide` skill).
- **Changing a skill**: Read [`docs/MAINTAINING.md`](docs/MAINTAINING.md) first, then `docs/<skill>/MAINTAINING.md` if it exists. Tests are in `tests/<skill>/`.
- **Where a new standard goes**:
  - A small rule (one tool or one decision) is one file in `conventions/`, about 60 lines or fewer, in a fixed shape: a one-sentence rule, `## Why?` naming the failure it prevents, `## Implementation` with copy-paste steps.
  - A standard with scripts or a process of its own is a skill: `skills/<name>/`, with `docs/<name>/` and `tests/<name>/`.
  - A file a repository copies to adopt the standards lives in `adoption/`.
  - A new convention also needs one line in `adoption/agents-instructions/architecture-reference.md` and one entry in `README.md`.
- **Markdown style**: Prose is not hard-wrapped; one paragraph is one line. Text inside a fenced block that a person will copy into a chat wraps at roughly 80 characters. Dash bullets, asterisk emphasis. No Prettier — it rewrites emphasis markers and re-pads tables.
- **No legacy context**: Documentation describes the current standard only. Do not explain what a template used to contain or how a workflow used to behave. Write for someone who arrived today.
- **Accuracy over completeness**: Do not document a command, input, or path you have not verified exists. In a standards repo, an invented rule propagates.

### Non-negotiables

- Never change a placeholder string or required section in `adoption/AGENTS-template.md` without making the matching change in `.github/workflows/standards.yml`.
- Never perform a git write operation without explicit, per-operation approval.

## AI Agent Workflow (The "task-plans" system)

Plans, task breakdowns, investigation notes, and progress logs are Markdown artifacts under `task-plans/[status]/[category]/`. Status is `todo`/`doing`/`review`/`done`. This project's categories are `features`, `fixes`, and `analysis`.

- **The skill owns the process — read it before you act on it**: Before planning a non-trivial task, creating, moving, or completing an artifact, or resuming earlier work, read [`skills/task-plans/SKILL.md`](skills/task-plans/SKILL.md) in full. This repository is the skill's source, so it is read from `skills/` here rather than `.agents/skills/`. Its Procedure 0 decides whether a task needs an artifact.
- **The deliverable is the artifact, not the chat reply**: When the user asks for a plan, review, audit, or analysis, the deliverable is the artifact file. Reply with a link and a short summary.
- **The board is state, not a source of work**: Never pick work from the `task-plans` board on your own. Take the top card only when the user says to take the next task, or to work or review the board on your own; the skill says how. The user attaches or names the artifact when one is relevant.
- **Park stray findings**: Append one short entry to [`task-plans/todo/notes.md`](task-plans/todo/notes.md) and continue the current task.

The `task-plans` skill takes its quality bar from `Development Rules`. For this repository, every plan also includes: every path, command, and link is verified to exist.

## Reasoning & Pushback

- **Fact-based, not agreeable**: If a request conflicts with a standard published here, say so and explain the downstream effect before acting.
- **Critical plan evaluation**: Prior artifacts and templates are inputs, not gospel. Verify a claim against the files before building on it. Flag gaps and conflicts before implementing, and propose an alternative.
- **No silent omissions**: If a referenced file, consumer, or check is being skipped, say what was skipped and why.

## Writing Style

Applies to everything: chat replies, standards, templates, skills, and `task-plans/` artifacts.

- **Plain English**: Write for non-native readers. One idea per sentence. Prefer the common word. No idioms. Keep technical terms exact.
- **Direct sentences**: Subject, verb, object. Active voice.
- **Zero filler**: No pleasantries, no apologies, no restating the request.
- **Say why a rule exists**: A standard nobody understands gets worked around. Every non-obvious rule in this repository names the failure it prevents. Match that.
- **Copyable text as code blocks**: A prompt, template, message, or config value the user will paste elsewhere goes in a fenced block.
- **Files over chat for durable output**: Anything meant to persist lives in a file you link to. If a draft reply contains a heading, a table, a list of findings, or more than about ten lines, write it to a file instead and reply with the link plus a short summary. Short answers, status lines, and clarifying questions stay in chat.
- **Analysis is a deliverable**: A review, audit, critique, comparison, or gap analysis is durable output. Write it into the artifact it assesses, or a new one under `task-plans/[status]/analysis/`, then summarize it in chat. No finding may exist only in the conversation.

## Commands

This repository has no package manifest, so there is no build or typecheck. Markdown lint, GitHub Actions lint, the tests, and `plans.mjs check` are the automated gates and run in CI.

```sh
npx markdownlint-cli2 "<the files you changed>"
actionlint
node --test tests/*/*.test.mjs
node skills/task-plans/scripts/plans.mjs check
```

The board is not a gate and an agent never runs it: `node skills/task-plans/scripts/board.mjs` serves the same board as a local web page for a person.

Lint the Markdown files you changed, not the whole repository. `actionlint` checks every workflow in `.github/workflows/`. `node --test` runs the tests for the skill scripts and for the template check, and needs Node 18 or newer. `plans.mjs check` checks this repository's own artifacts. [`.markdownlint.jsonc`](.markdownlint.jsonc) disables the rules this repository breaks by design, with the reason recorded in the file. `profile/README.md` suppresses its intentional inline HTML and emphasis-as-heading rules locally.

Before finishing a change to a shipped asset, verify by hand:

- Every relative link in a file you touched resolves.
- No file still references a path you renamed: `grep -rn "<old path>" --include='*.md' --include='*.yml' .`
- A change to `adoption/AGENTS-template.md` is reflected in `.github/workflows/standards.yml`, `adoption/AGENTS-init.md`, and `prompt-library/adoption.md`.

## Git

- **No git write ops without explicit per-operation approval**: `git commit`, `git push`, `git add`, branch changes, resets, and amends each require their own approval, even mid-workflow. Read-only git commands are fine.
- **Base branch**: `main`.
- **Diff review**: `git diff main...HEAD -- .`
- **Branch**: `type/short-description` — for example `docs/agents-md-template-rename`.
- **Commit and PR title**: `type(scope): description` — for example `docs(templates): rename AGENTS.md to AGENTS-template.md`.
- **Types**: `feat`, `fix`, `chore`, `refactor`, `docs`.
