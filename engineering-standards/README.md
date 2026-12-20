# Engineering Standards

The company-wide engineering standards, the templates and shared assets a repository adopts to meet them, and the CI that checks it did. These apply across all repositories and teams unless explicitly stated otherwise. Some of what a compliant repo installs — the skills and the reusable workflows — lives at the root of this repository, and is documented here because adopting it is part of the standard.

Read this file top to bottom the first time; afterwards it is an index.

## Adopting the standards

- [adoption/prompts.md](adoption/prompts.md) - Copy-paste prompts for handing adoption to an LLM agent: new project, existing project, and post-update refresh. They tell the agent to follow `AGENTS-init.md` rather than restating it, so the procedure stays in one place.
- [adoption/templates/](adoption/templates/) - The files those prompts work from: `AGENTS-template.md`, `AGENTS-init.md` (the one-time setup procedure), `agents-instructions/` companion reference files, and the `README.md` hints.

## Conventions

One small rule each, in a fixed shape: the rule, why it exists, how to implement it.

- [conventions/env-loading.md](conventions/env-loading.md) - Loading `.env` files in a monorepo: one root loader, `dotenv-cli`, and why the `-e` paths are relative to the repo root.
- [conventions/preferred-stack.md](conventions/preferred-stack.md) - The stack to pick when a repository has no opinion yet, and when to deviate.

## Standards with their own folder

A standard that needs setup steps, scripts, or tests of its own gets a folder.

- [local-llm/](local-llm/) - The local LLM contract: agents delegate bulk and mechanical sub-tasks to the company's free local model. Per-machine setup, two tiers, failure behaviour, how far to trust the output, and a starter `local-llm.env.example`.
- [task-plans/](task-plans/) - The tests for the `task-plans` skill's two scripts — `plans.mjs`, the command line for agents, and `board.mjs`, the web board for people; both call the same rules in `scripts/lib/` — plus [task-plans/board.md](task-plans/board.md), the board's documentation for people, and [task-plans/agents.md](task-plans/agents.md), how to let agents work the board unattended. The process itself is in the skill.

## Skills

Project-agnostic agent guidance, shared across repos via the [`skills` CLI](https://github.com/vercel-labs/skills). Install, refresh, and commit rules are in step 1 of [`adoption/templates/AGENTS-init.md`](adoption/templates/AGENTS-init.md).

| Skill                                                                 | Purpose                                                                                                     |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| [`task-plans`](../skills/task-plans/SKILL.md)                        | A kanban for one repository, kept in git: one artifact per task through todo/doing/review/done, a board state file for priority, order, owner, blocked, dependencies and moves, a script for agents, a local web board for people, self-review and acceptance. |
| [`prompt-authoring-guide`](../skills/prompt-authoring-guide/SKILL.md) | How to write and review handoff prompts that instruct a fresh agent session to produce a plan.             |
| [`local-llm-delegation`](../skills/local-llm-delegation/SKILL.md)     | Optional. When and how an agent delegates bulk or mechanical sub-tasks to the local LLM. See [the standard](local-llm/README.md). |

`local-llm-delegation` is optional and is not part of the install command in step 1. A repository that uses it adds it with `npx skills add web3web4/.github --skill local-llm-delegation --copy -a github-copilot -y`, and passes `skills: task-plans prompt-authoring-guide local-llm-delegation` to `skills-drift.yml`. The default `skills` input stays unchanged, so repositories that have not installed it keep passing.

**Skills carry no project-specific content.** Updates overwrite them wholesale, so never edit an installed copy. A skill defines the process; the project defines the details. Anything that legitimately differs per project — quality-gate commands, language-specific checks, git conventions — goes in that repo's `AGENTS.md` under `Development Rules`, `Commands`, and `Git`.

## Reusable Workflows

Call the three reusable workflows and add the local `actionlint` job in a consuming repo's `.github/workflows/standards.yml`; step 5 of [`adoption/templates/AGENTS-init.md`](adoption/templates/AGENTS-init.md) has the YAML and the inputs.

- [`skills-drift.yml`](../.github/workflows/skills-drift.yml) - Fails when a vendored skill differs from upstream, or when `skills-lock.json` is missing or records a local install source.
- [`agents-md-check.yml`](../.github/workflows/agents-md-check.yml) - Fails when `AGENTS.md` is missing, still contains a template placeholder or a `<!-- Setup:` comment, lacks a required section, still references `AGENTS-init.md`, or lists a `pnpm <script>` under `## Commands` that no longer exists in the root `package.json`. Inputs: `requiredSections`, `verifyScripts`.
- [`task-plans-check.yml`](../.github/workflows/task-plans-check.yml) - Runs the vendored `plans.mjs check`. Fails when an artifact breaks the `task-plans` template, an entry of `board.json` names no artifact or holds a bad value, or a Markdown file still names the folder an artifact has moved out of. No inputs.
- `actionlint` - Validates GitHub Actions workflow syntax using a versioned upstream release without adding a project dependency.

The `## Commands` check matters more than it looks. The `task-plans` skill sends every agent session there to find the quality gates, so one stale script name disables the gates for every future task without any other signal.

## Principles

1. **Follow Industry Standards**: Always prefer common, well-established community conventions over custom in-house solutions. Don't reinvent the wheel.
2. **Be Pragmatic**: Adopt tools that solve actual problems with the lowest maintenance burden.
3. **Standardize Where Valuable**: If a problem is solved three times in three ways, it belongs here.
4. **Keep it Concise**: Standards should be quick to read, focused on implementation over theory, and easy to copy-paste.
