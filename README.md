# web3web4/.github

The organization's shared engineering standards. Nothing here runs as a service: other repositories copy, install, or call what is here. The standards apply to all repositories and teams unless stated otherwise.

| Folder | What it holds |
| --- | --- |
| [adoption/](adoption/) | What a repository copies to adopt the standards. [AGENTS-init.md](adoption/AGENTS-init.md) is the procedure. |
| [conventions/](conventions/) | One rule per file: the rule, why, how |
| [skills/](skills/) | Agent skills a repository installs |
| [docs/](docs/) | Per skill: how to use it and how to change it |
| [tests/](tests/) | The tests of the skill scripts and of the template check |
| [prompt-library/](prompt-library/README.md) | Prompts to paste into an agent or a chat |
| [.github/workflows/](.github/workflows/) | The CI check a repository calls |
| [profile/](profile/) | The organization page at [github.com/web3web4](https://github.com/web3web4) |

To adopt the standards, paste one of the [adoption prompts](prompt-library/adoption.md). To work on this repository with an agent, see [AGENTS.md](AGENTS.md).

## Conventions

- [Env loading](conventions/env-loading.md): one root `.env.local`, loaded with `dotenv-cli`.
- [Preferred stack](conventions/preferred-stack.md): what to use when a repository has no reason to choose otherwise.

## Skills

| Skill | Purpose |
| --- | --- |
| [task-plans](skills/task-plans/SKILL.md) | A kanban kept in git, with a script for agents and a web board for people. [Docs](docs/task-plans/README.md) |
| [prompt-authoring-guide](skills/prompt-authoring-guide/SKILL.md) | How to write a handoff prompt that produces a plan |
| [local-llm-delegation](skills/local-llm-delegation/SKILL.md) | Optional. Sends bulk and mechanical sub-tasks to the company's local LLM. [Docs](docs/local-llm-delegation/README.md) |

A skill defines a process and carries no project-specific content; the project's `AGENTS.md` supplies the details. [AGENTS-init.md](adoption/AGENTS-init.md) has the install commands.

## CI check

A repository calls one workflow, [`standards.yml`](.github/workflows/standards.yml). It fails when an installed skill differs from this repository, `AGENTS.md` is unfilled or names a command that does not exist, a task-plans artifact breaks the skill's rules, or a workflow file is invalid. Step 5 of [AGENTS-init.md](adoption/AGENTS-init.md) has the file to copy.

## Principles

1. **Follow industry standards.** Prefer a well-established community convention to a custom solution.
2. **Be pragmatic.** Adopt the tool that solves an actual problem with the lowest maintenance burden.
3. **Standardize where valuable.** A problem solved three times in three ways belongs here.
4. **Keep it concise.** A standard is quick to read and easy to copy.
