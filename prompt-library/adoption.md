# Adoption Prompts

Prompts for handing standards adoption to an agent. Pick one, paste it into a **fresh** session in the target repository, and approve the plan before anything beyond the scaffold is written. The procedure is [`AGENTS-init.md`](../adoption/AGENTS-init.md); the prompts add only what an agent otherwise gets wrong.

For prompts 1 and 2, attach [`adoption/`](../adoption/) and [`conventions/`](../conventions/), or open this repository in the same workspace and say so in the prompt:

```bash
git clone https://github.com/web3web4/.github.git ~/repos/web3web4/.github
code --add ~/repos/web3web4/.github
```

## 1. New project

Use when the repository has no `AGENTS.md`, or only the unfilled template.

```text
Set this repository up against the web3web4 engineering standards.

adoption/AGENTS-init.md in web3web4/.github is the authoritative procedure. Start
by copying it into this repo's root, per its own instructions at the top of the
file, then follow it in order, from step 1 to the end, and finish by working its
Checklist. Do not improvise around it and do not reorder it: steps 1 and 2 exist
first for a reason stated in the file.

After step 2, read .agents/skills/task-plans/SKILL.md in full, write a plan
artifact covering the remaining steps, and wait for my approval before
continuing.

Constraints the procedure assumes but does not spell out:
- Decide the Project Type before writing anything. If this is not a software
  repo, apply the "Non-Development Projects" section instead of the dev-only
  steps.
- Do not invent architecture. If you cannot determine the stack, auth model, or
  data layer by reading the code, ask me. A plausible guess in AGENTS.md is worse
  than a gap, because every future session will treat it as fact.
- Every command you write under `## Commands` must exist and must pass. Run each
  one once. Do not copy the template's example commands.
- Ask for explicit approval before any git write operation.

Report the Checklist at the end, item by item, as pass or fail with evidence.
```

## 2. Existing project

Use when the repository already has working conventions. The risk is an agent flattening a deliberate choice into the template default, so the prompt forces an audit before any write. Attach the repository's `AGENTS.md` and `CLAUDE.md` too.

```text
Retrofit the web3web4 engineering standards onto this existing repository.

adoption/AGENTS-init.md in web3web4/.github describes the target end state. It is
written for greenfield repos, so adapt it: do not run it top-down over working
conventions.

Phase 1, read-only. Produce a gap table: for each AGENTS-init step and Checklist
item, record present / partial / missing, and what this repo does today instead.
Include the real build, test, lint, and typecheck commands, verified by reading
package.json and running each one. Write no files in this phase.

Phase 2. Do AGENTS-init steps 1 and 2 only (shared skills, task-plans scaffold)
if they are missing. Read .agents/skills/task-plans/SKILL.md in full. Put the gap
table and the migration steps into a plan artifact. Stop and wait for my
approval.

Phase 3, after approval only. Implement.

Constraints:
- Existing conventions win over the template when they are deliberate and
  working. Flag each divergence with a recommendation. Do not silently normalise.
- Keep the AGENTS.md content that is still true. Reorganise into the template's
  section order. Do not delete a project rule you have not verified is stale.
- A command that fails today gets reported, not deleted, and not worked around by
  changing unrelated code.
- The standard checks live in one workflow, standards.yml. A separate workflow
  file that does the same job is a gap: flag it for removal.
- Ask for explicit approval before any git write operation.
```

## 3. Refresh after upstream changes

Use now and then, or when CI reports drift. Attach nothing: the agent fetches the current standards itself.

```text
Re-align this repo with the current web3web4 engineering standards.

Run `npx skills update`. Then diff this repo's AGENTS.md and agents-instructions/
against the current files under adoption/ in
https://github.com/web3web4/.github, and re-run the AGENTS-init Checklist against
the repo as it stands now. Run
`node .agents/skills/task-plans/scripts/plans.mjs check` and include what it
reports.

Report only substantive drift: a section the template now requires that we lack,
a rule whose meaning changed, a command under `## Commands` that no longer runs,
or a standards.yml that does not match AGENTS-init step 5. Ignore wording
differences and intentional project-specific content.

Propose the edits and wait for my approval before applying them.
```

## As a slash command

To adopt the standards from any workspace, including a repository that has no standards files yet, save prompt 1 as `adopt-standards.prompt.md` in your editor's user prompts folder, under this header:

```text
---
description: Set up this repo against the web3web4 engineering standards
---
```
