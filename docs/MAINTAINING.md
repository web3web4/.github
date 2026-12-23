# Maintaining the skills

A repository that installs a skill gets all of `skills/<name>/`, and its agents pay for what they read there. So a skill folder holds only what an agent needs to do the work. Documentation for people and the reasons why go in `docs/<name>/`, tests in `tests/<name>/`. This page holds what all skills share; what is specific to one is in its `docs/<name>/MAINTAINING.md`. None of it is fixed: if a better design breaks a rule here, make the case and change the rule.

## What a skill tries to be

- **Cheap to load.** A line earns its place when it changes what an agent does.
- **Project-agnostic.** A skill defines a process, and the project's `AGENTS.md` supplies the details. Never name a repository, stack, command, or path that exists in only one project.
- **Portable.** Scripts run with plain `node`, version 18 or newer, with no dependencies, in a repository of any stack. Some repositories lint them, so keep to `eqeqeq`, `prefer-const`, `no-unused-vars`, `no-empty`, `no-unused-expressions` and `no-unsafe-finally`.
- **Guessable.** A wrong command answers with the right one, and every failure has an exit code.

## Where a sentence goes

| It is for | Place |
| --- | --- |
| Deciding whether the skill applies, loaded in every session | `description` in `SKILL.md` |
| Every use of the skill | `SKILL.md` |
| One case only | Its own file, which `SKILL.md` points to |
| A command or a flag | `--help`, at most 25 lines |
| A person, or the reason why | `docs/<name>/` |
