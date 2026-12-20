# AGENTS-init.md — Project Setup

> Use this file **once** when initializing a new project. Copy it into the target repo's root first — the Checklist below has you delete it there once setup is done, and the `agents-md` CI check looks for that copy. Then run through the setup actions and checklist.

---

## Preferred Stack

The default stack lives in [the preferred-stack convention](https://github.com/web3web4/.github/blob/main/engineering-standards/conventions/preferred-stack.md).

---

## Non-Development Projects

If this project is **not a software development repo** (e.g., documentation, research, regulatory submissions):

- Set `## Project Type` in `AGENTS.md` to the appropriate value.
- **Skip** _Set up agents-instructions/_, _Apply the conventions_, and the quality-gate items in the Checklist. Or replace them with an equivalent/similar step, if applicable. A non-development project skips the conventions that name software tools.
- **Keep**: `AGENTS.md`, the shared skills, the CI checks, and the `task-plans/` scaffold. Set the categories in `AGENTS.md` to `drafting`/`revisions`/`analysis`, or names that fit this project's actual recurring work better (e.g. `planning`/`comms`/`analysis` for an event-organizing project).
- **Delete** `agents-instructions/architecture-reference.md` — or replace it with the equivalent file for this project. If nothing is left, delete the `agents-instructions/` folder.
- The default `Development Rules` in the `AGENTS.md` template are written for code. Replace them with the rules that actually apply to this project — sourcing, accuracy, review.

_Optional starter for regulatory, legal, or fact-sensitive documentation projects — adapt or drop what doesn't apply:_

- **No-Invention Rule (HARD RULE)**: Do not write any fact, number, date, name, citation, commitment, or timing claim that the user has not explicitly provided, that is not already in this repository, or that cannot be cited or verified. Replace an unverified claim with a `<!-- TODO (author): verify and cite source -->` placeholder instead of guessing.
- **Source-Comment Rule**: Every factual claim, statistic, date, or third-party statement gets an inline comment recording where it came from: `<!-- source: <URL or file path or "user (YYYY-MM-DD)">; verified YYYY-MM-DD by <agent> -->`.
- **Draft-status marker**: Documents are working drafts until marked `[FINAL]`.
- **Expert review required**: State the applicable professional review this project needs before external submission (legal, compliance, technical) and who must perform it.

If the workspace has a document-driven workflow (a form, a checklist, a build pipeline), add a short numbered `## How This Workspace Works` section to `AGENTS.md` describing the operating loop, not just the file list.

---

> **Do steps 1 and 2 first, before anything else.** They are ordered ahead of the writing steps on purpose: the `task-plans` skill governs how an agent plans work, and the `task-plans/` folder is where the plan artifact goes. An agent that starts at step 3 has neither, so it cannot follow the process it is about to be told to follow.

## 1. Install the shared skills

```bash
npx skills add web3web4/.github \
  --skill task-plans \
  --skill prompt-authoring-guide \
  --copy -a github-copilot -y
```

This writes `.agents/skills/<name>/SKILL.md` for each skill plus a `skills-lock.json` at the repo root. Commit all of it.

`.agents/skills/` is the project skill path shared by GitHub Copilot, Codex, Cursor, Gemini CLI, Antigravity, Cline, Zed, Amp, and OpenCode — one install covers all of them. Claude Code reads `.claude/skills/` instead; rather than duplicating the files, point `CLAUDE.md` at the `.agents/skills/` paths directly.

Refresh later with `npx skills update`. These skills are project-agnostic — **never edit an installed file**, updates overwrite it. Project-specific rules belong in `AGENTS.md`.

Add `.agents/skills/` to the ignore file of every formatter or linter that would rewrite or fail it (for Prettier, `.prettierignore`). The skills ship scripts as well as Markdown, in the source repository's style. A formatter that rewrites them makes `skills-drift` fail, and a format check fails on code this project does not own.

> Install from the GitHub source, not a local path. `skills-lock.json` records the source verbatim, and a local path is an absolute machine-specific path that breaks `npx skills update` for everyone else.

## 2. Scaffold task-plans

```bash
mkdir -p task-plans/{todo,doing,review,done}/{fixes,features,analysis}
mkdir -p task-plans/todo/deferred
mkdir -p task-plans/others/prompts
touch task-plans/todo/notes.md
echo "task-plans/.board.lock" >> .gitignore
echo "task-plans/board.json" >> .prettierignore
```

No need to add `.gitkeep`. `task-plans/board.json`, the board state, appears when the script first records a move; commit it with the artifacts, and keep it in `.prettierignore` so no formatter rewrites it. `task-plans/.board.lock` exists only while a script writes; it is ignored so a lock left by a crash never reaches another clone. Adjust the category names if this project uses a different set — whatever you pick here must match the categories you write into `AGENTS.md` in the next step.

## 3. Fill in AGENTS.md

Copy `adoption/templates/AGENTS-template.md` to the repo root as `AGENTS.md`. It ships under a different name only so that it does not act as an instruction file inside the standards repo — the copy in your repo must be named `AGENTS.md`.

Then replace every `...` line and `[bracketed]` placeholder with this project's facts, and act on each `<!-- Setup:` comment:

- Project Overview (name, description, apps/packages)
- Project Status
- Development Rules (especially Testing strategy)
- Commands — the quality gates. The template ships an example for a TS/pnpm stack; replace it with this project's actual commands. The `task-plans` skill sends the agent here to find them, so a section left as the example (or emptied out) means the gates never run. If the project has other workflows worth documenting (cold-start scripts, environment resets, scoped per-app commands, running a single test), list them in a `### Dev workflows` subsection above the quality gates.
- Git — the base branch and the diff-review command, with this project's lockfile and generated paths excluded.

The skill owns the process and the completion procedure. `AGENTS.md` supplies what differs per project: category names, the quality bar under `Development Rules`, commands, and git conventions. The template's `Development Rules` are defaults for a code project; keep the ones that apply and make them specific. The agent adds each rule a task can touch to its plan as a checkbox, so keep those rules specific and testable. If the project has 2+ recurring task types with different rules (e.g. drafting different document kinds, or working in different app layers), add a `### When doing X` subsection under `Development Rules` for each, instead of one long generic list.

When done, delete the `> **Setup guide:**` line and every `<!-- Setup:` comment. Each line of `AGENTS.md` costs every agent session context, and the `agents-md` check fails while one remains.

## 4. Set up agents-instructions/

Copy the `agents-instructions/` folder from the templates into your repo root. Then fill in:

- **`architecture-reference.md`**: List your actual tech stack, standard engineering patterns (copy one line per pattern from [the conventions](https://github.com/web3web4/.github/tree/main/engineering-standards/conventions)), and key architectural decisions. One line per constraint. Format: `**Topic**: Constraint.`

  Examples to inspire:

  ```markdown
  - **Auth**: Supabase SSR only. No client-side auth flows.
  - **Data Fetching**: RSC by default. `use client` only when interactive.
  - **State**: URL params for shareable, Zustand for complex local.
  - **API Design**: All endpoints validated with Zod. Return typed responses.
  ```

Keep this folder small. It holds deep reference material read on demand, not rules the agent needs every session — those go in `AGENTS.md`. Do not add implementation or completion checklists here: the quality bar is `Development Rules` in `AGENTS.md`, and the `task-plans` skill owns completion.

> The `task-plans/` workflow mechanics and the prompt authoring guide are **not** copied into `agents-instructions/`. They are project-agnostic and installed as shared skills in step 1.

## 5. Add the standards CI checks

Create `.github/workflows/standards.yml`:

```yaml
name: Standards

on:
  push:
    branches: [main]
  pull_request:

jobs:
  skills-drift:
    uses: web3web4/.github/.github/workflows/skills-drift.yml@main
  agents-md:
    uses: web3web4/.github/.github/workflows/agents-md-check.yml@main
  task-plans:
    uses: web3web4/.github/.github/workflows/task-plans-check.yml@main

  actionlint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Download actionlint
        id: get_actionlint
        run: bash <(curl -fsSL https://raw.githubusercontent.com/rhysd/actionlint/v1.7.12/scripts/download-actionlint.bash)
        shell: bash
      - name: Lint GitHub Actions
        run: ${{ steps.get_actionlint.outputs.executable }} -color
        shell: bash
```

`skills-drift` fails if a vendored skill differs from upstream, or if `skills-lock.json` is missing or records a local install source.

`agents-md` fails if `AGENTS.md` is missing, still contains a template placeholder or a `<!-- Setup:` comment, is missing a required section, still references this setup file, or lists a `pnpm <script>` under `## Commands` that does not exist in the root `package.json`. That last check is what stops the quality gates from rotting: the `task-plans` skill sends every agent to `## Commands`, so a stale script name there silently disables the gates.

`task-plans` runs the vendored `plans.mjs check`. It fails if an artifact breaks the skill's template, if an entry of `task-plans/board.json` names no artifact or holds a bad value, or if a Markdown file still names the folder an artifact has moved out of. Without it, those problems build up unseen until someone runs the refresh prompt.

`actionlint` validates GitHub Actions workflow syntax. The workflow downloads actionlint from its versioned upstream release, so it does not require a project dependency.

> New repo with no commits yet? Rename the default branch to `main` before the first commit (`git branch -M main`) so it matches this workflow's `branches: [main]` trigger and the `Git` section's base branch in `AGENTS.md`. `git init` still defaults to `master` in some environments.

`skills-drift` and `agents-md` take inputs. Override them only when the project legitimately differs:

```yaml
  agents-md:
    uses: web3web4/.github/.github/workflows/agents-md-check.yml@main
    with:
      requiredSections: Project Overview,Project Status,Project Type,Development Rules,Commands
      verifyScripts: true # set false for non-pnpm or non-development repos
```

## 6. Apply the conventions

Apply each file in [`conventions/`](https://github.com/web3web4/.github/tree/main/engineering-standards/conventions) that fits this project. Each one is a short rule with copy-paste steps.

- **Env loading** ([conventions/env-loading.md](https://github.com/web3web4/.github/blob/main/engineering-standards/conventions/env-loading.md)): install with `pnpm add -wD dotenv-cli`, then point each app script at the workspace-root `.env.local`.

## 7. Optional: README.md hints

[`adoption/templates/README.md`](README.md) has a short list of non-exclusive, optional sections (a pointer to `AGENTS.md`, a status badge, a quick-start link) worth adding to this project's existing `README.md` for human readers. Copy only what fits — it is not a drop-in replacement.

## 8. Ask about a local LLM

Ask the user: "Is there a local LLM this project's agents may use for bulk or mechanical sub-tasks?" Ask it at setup, and again when you retrofit a repo that has no `local-llm-delegation` skill installed. Do not assume an answer, and do not skip the question because the machine has no config file yet.

- **No**: skip the rest of this step. Install nothing and add nothing to `AGENTS.md`.
- **Yes**: follow [the local LLM standard](https://github.com/web3web4/.github/blob/main/engineering-standards/local-llm/README.md) setup, steps 1 to 4. Ask which data must not go to the local LLM and write it into the `AGENTS.md` block in place of `nothing`. Add `local-llm-delegation` to the `skills` input of `skills-drift.yml`. Run `ask.mjs --check` and report its output.
- **The user has no endpoint or key yet**: install nothing. Tell the user the standard's setup step 1 is theirs to do. Never ask the user to paste a key into the chat, and never write one into a repository file.

## Checklist

In order. The first two unblock every step after them.

- [ ] Installed the shared skills and committed `.agents/skills/` + `skills-lock.json`
- [ ] Scaffolded `task-plans/` directory
- [ ] Filled in AGENTS.md (Project Overview, Project Status, Project Type, Development Rules, Commands, Git)
- [ ] Every command listed under `## Commands` exists and was run once to confirm it passes
- [ ] _(dev only)_ Copied and filled in `agents-instructions/architecture-reference.md` (tech stack, patterns, architectural decisions)
- [ ] Added `.github/workflows/standards.yml` with `skills-drift`, `agents-md`, `task-plans`, and `actionlint` jobs. And deleted, if previously existed, `skills-drift.yml` and `agents-md.yml`.
- [ ] _(Claude Code projects)_ Pointed `CLAUDE.md` at the `.agents/skills/` paths
- [ ] _(dev only)_ Applied each convention in `conventions/` that fits this project
- [ ] _(optional)_ Applied relevant `adoption/templates/README.md` hints to this project's README.md
- [ ] Asked the user whether a local LLM is available, and set up `local-llm-delegation` only if the answer was yes
- [ ] _(non-dev)_ Never created `agents-instructions/` for a from-scratch repo, or deleted/replaced it if a prior dev-oriented setup had added it; rewrote `Development Rules` for this project's kind of work
- [ ] Removed the "Setup guide" line and every `<!-- Setup:` comment from AGENTS.md
- [ ] Deleted this file (the copy you made in the target repo's root, per the note at the top)
