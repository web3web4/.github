---
created: 2026-11-27 08:47
created_by: GitHub Copilot
edits:
  - date: 2026-11-27 08:53
    author: GitHub Copilot
  - date: 2026-11-27 09:14
    author: GitHub Copilot
---

# Reorganize engineering-standards

## Context

`engineering-standards/env-loading.md` is a 42-line rule about one tool (`dotenv-cli`). It sits at the top level as a peer of `local-llm.md`, which is a full standard with a script, a skill, and tests. A small implementation rule should not look like an architectural document.

A review of every file under `engineering-standards/` found more problems:

- **Four kinds of content share one flat level.** A small rule (`env-loading.md`), a heavy standard (`local-llm.md` plus a sibling `local-llm/` folder), adoption prompts, and templates all sit together. A reader cannot tell which kind a file is, and there is no obvious home for the next one.
- **A standard hides inside a delete-after-use file.** The "Preferred Stack" list lives in `templates/AGENTS-init.md`. Every consumer repo deletes that file after setup, so the defaults are gone from the repo and no agent can link to them later.
- **The same text is written twice.** The skills install command and the CI workflow YAML appear in both `engineering-standards/README.md` and `templates/AGENTS-init.md`. Two copies drift.
- **The init procedure has a tool-named step.** Step 6 is "Install dotenv-cli". The next convention would need a new step, a new checklist line, and a new non-dev skip rule.

Downstream breakage is accepted for this change. Every consumer is updated afterwards with the migration prompt at the end of this plan, so choose the best layout, not the most compatible one.

Read [`AGENTS.md`](../../../AGENTS.md) and [`skills/task-plans/SKILL.md`](../../../skills/task-plans/SKILL.md) in full before you start.

## Target layout

```text
engineering-standards/
  README.md                       index (restructured)
  adoption/                       NEW: how a repo adopts the standards
    prompts.md                    moved from engineering-standards/adoption-prompts.md
    templates/                    moved from engineering-standards/templates/ (contents edited)
  conventions/                    NEW: one small implementation rule per file
    env-loading.md                moved from engineering-standards/env-loading.md
    preferred-stack.md            NEW: extracted from adoption/templates/AGENTS-init.md
  local-llm/                      one folder per heavy standard
    README.md                     moved from engineering-standards/local-llm.md
    local-llm.env.example         unchanged
    ask.test.mjs                  unchanged
```

Placement rule for the future, to record in `AGENTS.md`:

- **A small rule** (one tool or one decision) is one file in `conventions/`. About 60 lines or fewer. Fixed shape: a one-sentence rule, `## Why?` naming the failure it prevents, `## Implementation` with copy-paste steps.
- **A standard with its own setup, scripts, or tests** is a folder named for it, with a `README.md` and its assets beside it. The folder sits at the top level of `engineering-standards/`.
- **Adoption material** (prompts, templates) lives in `adoption/`.

## Plan

### Pre-flight

- [x] Read `AGENTS.md` and the `task-plans` skill in full. Move this artifact to `task-plans/doing/features/` with `mv` and remove its line from `task-plans/todo/backlog.md`.
- [x] Run `git status --short`. It must be clean apart from this artifact.
- [x] Record the baseline reference list with `grep -rn "adoption-prompts\|templates/\|local-llm.md\|local-llm/\|env-loading" --include='*.md' --include='*.yml' --include='*.mjs' --include='*.jsonc' . | grep -v "^./task-plans/"`. The files that must change are `README.md`, `AGENTS.md`, `.markdownlint.jsonc`, `.github/workflows/agents-md-check.yml`, `skills/local-llm-delegation/scripts/ask.mjs`, and the Markdown files under `engineering-standards/`. `.github/workflows/standards.yml` and `ask.test.mjs` keep their `engineering-standards/local-llm/ask.test.mjs` path, so they should need no change.
- [x] Use plain `mv`. Do not use `git mv`, `git add`, or any other git write command. `AGENTS.md` requires per-operation approval for git writes.

### Move files

- [x] `mkdir engineering-standards/adoption engineering-standards/conventions`.
- [x] `mv engineering-standards/adoption-prompts.md engineering-standards/adoption/prompts.md`.
- [x] `mv engineering-standards/templates engineering-standards/adoption/templates`.
- [x] `mv engineering-standards/env-loading.md engineering-standards/conventions/env-loading.md`.
- [x] `mv engineering-standards/local-llm.md engineering-standards/local-llm/README.md`.
- [x] Leave no stub or redirect at any old path.

### Fix `local-llm/README.md` and the skill

- [x] In `local-llm/README.md`, fix the relative links. `local-llm/local-llm.env.example` becomes `local-llm.env.example`. `local-llm/ask.test.mjs` becomes `ask.test.mjs`. `../skills/...` becomes `../../skills/...`. Keep the `node --test engineering-standards/local-llm/ask.test.mjs` command as it is.
- [x] In `skills/local-llm-delegation/scripts/ask.mjs`, change the two mentions of `engineering-standards/local-llm.md` (header comment and the `--help` text) to `engineering-standards/local-llm/`. Keep `--help` at 25 lines or fewer. This is a substantive path change, not formatting, so the "no cosmetic skill edits" rule does not block it. Check `skills/local-llm-delegation/SKILL.md`: it names no path today, so it should stay unchanged and at 40 lines or fewer.
- [x] Run `node --test engineering-standards/local-llm/ask.test.mjs`. It must pass.

### Convert env-loading into a convention

- [x] Edit `conventions/env-loading.md`:
  - Keep the shape: one-sentence rule, `## Why?`, `## Implementation`.
  - Use one spelling of the install command everywhere: `pnpm add -wD dotenv-cli`. The file says `pnpm add -w -D` and `AGENTS-init.md` says `-wD`.
  - State the scope in one line: Node and TypeScript monorepos that use pnpm.
  - Verify the claim "`dotenv-cli` v11+ silently ignores missing local files" against the package's release notes or by running it with a missing file. Fix or remove it if you cannot confirm it. A false claim in a standard propagates.
  - Keep the `--` explanation. Add the relative-path-by-app-depth note that step 6 of `AGENTS-init.md` carries today (`../../` changes with app depth).

### Extract the stack defaults

- [x] Create `conventions/preferred-stack.md` from the "Preferred Stack" section of `adoption/templates/AGENTS-init.md`. Keep the list and the sentence "Deviate only when the project has a specific reason to." Add `## Why?`: one default stack lets agents and people move between repositories without relearning, and a stated deviation reason keeps it honest. Add no technology the current text does not list.
- [x] In `AGENTS-init.md`, replace the "Preferred Stack" section with one line that links to the file by absolute URL (`https://github.com/web3web4/.github/blob/main/engineering-standards/conventions/preferred-stack.md`). The file is copied into consumer repos, so relative links would break there.
- [x] In `adoption/templates/agents-instructions/architecture-reference.md`, add one line under `## Tech Stack` that points at the same URL ("Defaults: ..."). Keep the existing placeholder lines.
- [x] `AGENTS-template.md` and `agents-md-check.yml` need no placeholder or section change. Confirm by reading the workflow: it greps `AGENTS.md` only, plus the `AGENTS-init.md` presence check.

### Make the init procedure generic over conventions

- [x] In `AGENTS-init.md`, rename step 6 from "Install dotenv-cli" to "Apply the conventions". The body: apply each file in `conventions/` that fits this project, with the absolute URL of the folder. Give env-loading as the first bullet, with `pnpm add -wD dotenv-cli` and a link to the file. Drop the depth note, which now lives in the convention.
- [x] In the "Non-Development Projects" section, change the skipped step name _Install dotenv-cli_ to _Apply the conventions_, and say that a non-dev project skips the conventions that name software tools.
- [x] In the Checklist, replace `Installed dotenv-cli and updated app scripts` with `Applied each convention in conventions/ that fits this project`. Keep the `_(dev only)_` marker.
- [x] In step 4, change the "org standards" link from the `engineering-standards/` folder to `engineering-standards/conventions/`.
- [x] In `architecture-reference.md`, change the env line's link to `.../engineering-standards/conventions/env-loading.md`. Each entry under `## Standard Engineering Patterns` is one line linking to one convention. That is how a new convention reaches every new repo.
- [x] In `AGENTS-init.md` and `architecture-reference.md`, the paths `templates/...` that name files in the standards repo become `adoption/templates/...`. Relative links between sibling template files stay as they are.

### Update the adoption prompts

- [x] In `adoption/prompts.md`, state once near the top that paths are relative to `engineering-standards/`. Rewrite the attach lists to match: `adoption/templates/AGENTS-init.md`, `adoption/templates/AGENTS-template.md`, `adoption/templates/agents-instructions/architecture-reference.md`, `adoption/templates/agents-instructions/README.md`, `adoption/templates/README.md`, and `conventions/` (replacing `env-loading.md`).
- [x] Fix the prose that points at "the next folder" and at `templates/`, and every relative link, for the new location. Do not change the prompt bodies beyond paths.

### Rewrite the index and the repository files

- [x] Rewrite `engineering-standards/README.md` with these sections in order: **Adopting the standards** (`adoption/prompts.md`, `adoption/templates/`), **Conventions** (`env-loading.md`, `preferred-stack.md`), **Standards with their own folder** (`local-llm/`), **Skills**, **Reusable Workflows**, **Principles**. Each entry is one line.
- [x] In **Skills**, keep the table, the opt-in paragraph for `local-llm-delegation`, and the "carry no project-specific content" paragraph. Replace the install command block with a link to step 1 of `AGENTS-init.md`. The opt-in sentence that names the command for `local-llm-delegation` stays, because `AGENTS-init.md` does not carry it.
- [x] In **Reusable Workflows**, keep the bullet list of what each workflow checks and the paragraph on why `## Commands` matters. Replace the YAML block with a link to step 5 of `AGENTS-init.md`.
- [x] Before you delete any duplicated block, confirm the exact fact exists in `AGENTS-init.md`: the `--skill` flags, `--copy -a github-copilot -y`, the three jobs, the pinned actionlint version. If a fact is missing there, move it there first. Never drop a fact. Keep **Principles** unchanged.
- [x] Root `README.md`: update the `engineering-standards/` row and the adoption link (`engineering-standards/adoption/prompts.md`).
- [x] `.github/workflows/agents-md-check.yml` line 44: change the URL to `.../engineering-standards/adoption/templates/AGENTS-template.md`. Only the message text changes, so the inputs stay backward compatible.
- [x] `.markdownlint.jsonc`: update the `templates/README.md` path in the comment.
- [x] `AGENTS.md`: update every moved path (the Project Overview bullet, the "three files" rule, the "Template naming" rule, the "Prompts have three homes" rule, the local LLM rule, the Commands section). Add one Development Rule, "Where a new standard goes", with the three placement bullets from the Target layout. A new convention also needs one line in `architecture-reference.md`, one bullet in `AGENTS-init.md` step 6, and one entry in the README index.
- [x] Keep the writing rules from `AGENTS.md`: plain English, one paragraph per line, dash bullets, asterisk emphasis, no legacy context ("this used to be at...") in any shipped file.

### Write the consumer migration prompt

- [x] Check the prompt in the section below against the final layout. Fix any path or step that differs. Every path in it must exist in the working tree.

### Verify and complete

- [x] `npx markdownlint-cli2` on every Markdown file you changed or created. Do not lint the whole repository.
- [x] `actionlint`, and `node --test engineering-standards/local-llm/ask.test.mjs`.
- [x] Rerun the baseline grep. No hit may use an old path: `engineering-standards/adoption-prompts.md`, `engineering-standards/templates/`, `engineering-standards/env-loading.md`, `engineering-standards/local-llm.md`. Done artifacts under `task-plans/` are history and stay as they are.
- [x] Every relative link in every file you touched resolves. Every absolute `github.com/web3web4/.github/blob/main/...` link points at a path that exists in the working tree (it returns 404 until merged, which is expected).
- [x] `git diff --stat` and `git status --short` show only the intended files. Under `skills/`, only `ask.mjs` changed.
- [x] Complete the artifact with Procedure 4. Do not commit. Propose this commit message and wait for approval: `docs(standards): group engineering-standards into adoption, conventions, and per-standard folders`. The body must name the downstream effect: moved paths, the changed `ask.mjs` (consumers that vendor `local-llm-delegation` see drift until `npx skills update`), and the migration prompt.

## Rationale

_Why this layout, and what was considered._

**Three folders, three questions.** A person arrives with one of three needs: adopt the standards (`adoption/`), follow a rule while coding (`conventions/`), or set up a bigger standard (`local-llm/`). A flat level made them guess. The placement rule gives the next file an obvious home, so the structure stays stable as the set grows.

**Why conventions, not a fold into the templates.** The rule would then exist only in files that get copied and edited per project. A single linkable source lets the templates and prompts say "see the convention" without restating it. The folder also gives the next small rule (lint config, commit format) a ready home with a fixed shape.

**Why the stack defaults move out of `AGENTS-init.md`.** That file is deleted after setup. A standard in a delete-after-use file is not a standard consumers can rely on, and `architecture-reference.md` already repeats half of it.

**Why `local-llm.md` becomes `local-llm/README.md`.** It removes the `local-llm.md` next to `local-llm/` pair, and GitHub renders a folder's README when you browse to it. It also fixes the shape for the next heavy standard. The cost is two path strings in `ask.mjs`. `ask.test.mjs` and `standards.yml` keep their paths, so the test stays outside the skill folder, as the existing rule requires.

**Why `adoption/` groups prompts and templates.** The prompts cannot work without the templates and `AGENTS.md` already treats them as one unit. Keeping them in one folder makes the coupling visible. The prompts attach `templates/...` paths that stay sibling-relative inside `adoption/`.

**Why `skills/` and `.github/workflows/` stay at the repository root.** The `skills` CLI and GitHub both require those locations. The README documents them because adopting them is part of the standard.

**Why no stub at old paths.** `AGENTS.md` says documentation describes the current standard only. A stub is legacy content. The migration prompt below repairs consumers instead.

**Why no `conventions/README.md`.** One index is enough, and it is `engineering-standards/README.md`. A second index would drift from the first.

**Assumptions to verify.** The `dotenv-cli` v11+ claim in `env-loading.md` is unverified. The consumer list is unknown, so the migration prompt searches for old references instead of assuming where they are.

## Consumer migration prompt

Give this prompt to an agent in a repository that was set up with the previous layout. It needs web3web4/.github at `main` after this change is merged, or open as a sibling folder. Paste it into a fresh session in the consumer repo.

```text
Update this repository from the previous web3web4 engineering-standards layout
to the current one. The source of truth is https://github.com/web3web4/.github,
branch main, folder engineering-standards/. If that repo is open as a sibling
folder, read it there instead.

Paths moved (old -> new, all under engineering-standards/):
- env-loading.md        -> conventions/env-loading.md
- adoption-prompts.md   -> adoption/prompts.md
- templates/            -> adoption/templates/
- local-llm.md          -> local-llm/README.md
New file: conventions/preferred-stack.md (the default stack, formerly inside
AGENTS-init.md). The AGENTS-init.md step "Install dotenv-cli" is now "Apply the
conventions".

Phase 1, read-only. Write no files.
1. Find every reference to an old path in this repo: search all .md and .yml
   files for "web3web4/.github" and "engineering-standards". Skip node_modules,
   .agents/skills/, and task-plans/done/ (history). Report a table: file, line,
   old text, new text.
2. Compare agents-instructions/architecture-reference.md with the current
   adoption/templates/agents-instructions/architecture-reference.md. Report
   whether it needs the new "Defaults:" line under Tech Stack and the new
   convention link in Standard Engineering Patterns. Keep this project's own
   stack content as it is.
3. Check .github/workflows/standards.yml still calls skills-drift.yml and
   agents-md-check.yml and runs actionlint, per step 5 of the current
   adoption/templates/AGENTS-init.md. Report only; the workflow inputs did not
   change.
4. Check whether the repo has .agents/skills/local-llm-delegation. If it does,
   the vendored script is out of date: plan to run `npx skills update`.
5. Report, without changing anything, whether the app scripts follow
   conventions/env-loading.md (dotenv-cli at the workspace root, one root
   .env.local). A gap here is a finding, not part of this migration.

Phase 2. Put the Phase 1 tables and the proposed edits into a plan artifact
under task-plans/, following .agents/skills/task-plans/SKILL.md. Stop and wait
for my approval.

Phase 3, after approval only. Make the edits. Run `npx skills update` only if
Phase 1 step 4 says so. Then run this repo's quality-gate commands from
AGENTS.md ## Commands and confirm they still pass.

Constraints:
- Update links only. Do not rewrite project-specific content in AGENTS.md or
  agents-instructions/.
- Never edit files under .agents/skills/ by hand.
- Ask for explicit approval before any git write operation.

Report what changed, file by file, with the old and new link.
```

---

## Outcome

Done 2026-11-27 09:14. The layout in "Target layout" is the layout on disk: `adoption/` (prompts + templates), `conventions/` (env-loading, preferred-stack), `local-llm/` (README + assets), and a rewritten `README.md` index. No stubs at old paths.

- `dotenv-cli` claim verified empirically, not from release notes: installed v11.1.0, v10.0.0 and v9.0.0 in a scratch project and ran `npx dotenv -e .env.missing -- node -e ...` — all three exit 0 and run the command. The missing-file behaviour is not v11-specific, so `conventions/env-loading.md` states it as verified on v9, v10 and v11 instead of claiming a v11+ change.
- `ask.mjs` updated in two doc-path mentions; `--help` is 23 lines, `SKILL.md` unchanged at 38. Only `ask.mjs` changed under `skills/`.
- Verification: markdownlint-cli2 on the nine changed Markdown files — 0 issues. `actionlint` — clean. `node --test engineering-standards/local-llm/ask.test.mjs` — 19/19 pass. Baseline grep rerun — no old path survives outside `task-plans/`. Every relative link in every touched file resolves, and every `github.com/web3web4/.github/blob/main/...` link points at a path that exists in the working tree (404 until merged).
- One pre-existing quirk noted, not caused by this change: `agents-instructions/README.md` links `../AGENTS.md`, which is correct at the template's destination (a consumer repo) but not inside this repo. Unchanged, as it behaves identically to the old layout.
- Downstream effect: consumers that vendor `local-llm-delegation` see `skills-drift` fail until they run `npx skills update`. The migration prompt in this artifact repairs consumer references to the old paths.
