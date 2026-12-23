# [Project Name] - Context for AI Agents

> **Setup guide:** Follow [AGENTS-init.md](AGENTS-init.md). When setup is done, delete this line and every setup comment in this file.

## Project Overview

**[Project Name]** is ...

- **[app/package]** — ...

<!-- Setup: Add a short directory tree here only when the repository has many files, names that are not obvious, or a structure that matters to the workflow. -->

## Project Status

...

## Project Type

`[Development — TypeScript]` <!-- Setup: One of: Development — TypeScript | Development — [language] | Documentation | Research | another short label. Remove the brackets. -->

## Development Rules

<!-- Setup: This is the project's quality bar. The defaults below suit a TypeScript code project. Name this project's real language, validation library, and test runner, delete each rule that does not apply, and add the rules unique to this codebase. AGENTS-init.md step 3 says how to shape them. If other repositories consume templates or assets from this one, add a rule that names those repositories and their manifests, and requires each change to be checked against them. -->

- **Code quality**: Strict TypeScript. No `any` and no other type escape hatch. Narrow unknown data; never assert its type.
- **Boundary validation**: Validate data that enters the system (request payload, form submission, file, external response) with `zod` before domain logic sees it. A failure produces an actionable error, never a raw stack trace.
- **Failure handling**: Anything that can fail reports the failure explicitly. Nothing fails silently, and nothing leaves partial output behind. An operation that crosses a network is safe to retry.
- **Shared types**: Declare a type that crosses the client–server boundary once, in a shared package. Never redeclare it per app.
- **Feedback and accessibility**: Every surface a person or caller touches (UI, command-line output, API response) gives clear feedback for success, loading, and failure. The UI is mobile-first: large touch targets, a visible focus state, no hover-only control, and no essential data hidden in a tooltip.
- **Code organization**: Keep domain logic apart from the framework, transport, and I/O layers. Never hardcode a path or value that belongs in configuration.
- **Comments**: Comment only a reason the code cannot show. No "removed X" markers, no "used by Y" hints, no restating what the code does.
- **Testing**: Pure logic and complex mappings have dedicated tests. Skip a test that cannot run in the current environment explicitly; never let it pass quietly. When a test fails, investigate the production code before you assume the test is wrong. Test runner and scope: ...
- **Spec**: `[spec path]` is the source of truth for requirements. If the code differs from it and the code is better, propose a spec update instead of "fixing" working code. <!-- Setup: Delete this rule if the project has no formal spec. -->
- **No backward compatibility**: The project has no external consumers. Never add shims, compatibility layers, aliases, or transitional adapters. Implement the cleanest design, even when it breaks an interface. <!-- Setup: Keep this rule only while it is true. -->
- **Live docs describe the current state**: Docs and code comments say what the system is and does now. No history ("used to", "no longer", before and after) and no pending work (TODO, "not yet", "when X lands"). Both belong in `task-plans/`. Keep the reason behind a decision; drop the story of how it was reached.
- **No volatile numbers in docs**: Name the command, not its result. Never state a test count, a per-package breakdown, or a task count: one new test makes it wrong, and nothing checks docs against code. Write "`pnpm test` green". A measured number belongs in the `task-plans/` artifact that measured it.
- **Documentation location**:
  - Architecture, API, and requirement docs → `docs/`
  - Static agent guidance, read on demand → `agents-instructions/`. Read [`architecture-reference.md`](agents-instructions/architecture-reference.md) there only when a task involves stack choices, a new dependency, or architecture. <!-- Setup: Delete this line if the project has no agents-instructions/ folder. -->
  - Plans, investigation notes, and progress logs → `task-plans/` (committed, never git-ignored)
  - Create a Markdown file anywhere else only when the task requires it.

### Non-negotiables

<!-- Setup: List the two to five rules whose violation causes a production bug, an outage, or silent data loss. General preferences stay in the list above. Delete this subsection if there are none. -->

## AI Agent Workflow

Plans, task breakdowns, investigation notes, and progress logs are Markdown artifacts under `task-plans/[status]/[category]/`, never chat output. The statuses are `todo`, `doing`, `review`, and `done`. This project's categories are `features`, `fixes`, and `analysis`. <!-- Setup: A non-development project picks its own categories; see "Non-Development Projects" in AGENTS-init.md. -->

- **Read the skill before you act on it**: Before you plan a non-trivial task, create, move, or finish an artifact, or resume earlier work, read [`task-plans`](.agents/skills/task-plans/SKILL.md) in full. Its Procedure 0 decides whether the task needs an artifact. If you have not opened the file in this session, you do not know its rules. Never edit anything under `.agents/skills/`: `npx skills update` overwrites it, and project rules belong in this file.
- **The board is state, not a source of work**: Never pick work from the board on your own. Take a card only when the user names it, tells you to take the next task, or tells you to work or review the board on your own.
- **Park stray findings**: Put a bug, idea, or pattern you notice during unrelated work into `task-plans/todo/notes.md` as one line with `node .agents/skills/task-plans/scripts/plans.mjs notes add "<text>"`, then continue the current task. Do not investigate it, and do not open an artifact for it.

## Reasoning & Pushback

- **Serve the intent, not the wording**: Before you act, work out what the user wants to achieve and which problem they want solved. Act on that understanding, not only on the literal words. If the literal request would not solve the problem, or you see a better way to solve it, say so before you act and recommend the alternative. Never replace the request with your own solution without saying so; the user decides. If you cannot tell what the user wants to achieve, ask.
- **Fact-based, not agreeable**: If a request rests on a wrong assumption, or conflicts with this project's conventions or architecture, say so directly and name the evidence. Agreement is not help: do not carry out a plan you expect to fail or to cause harm.
- **Verify plans before you follow them**: Plans, architecture docs, and earlier agent artifacts are inputs, not facts. Check their claims against the code and data first. Before you start, flag each gap, conflict, or weaker choice that would cause a bug, inconsistent data, or architectural drift, and propose an alternative. Skip cosmetic and subjective concerns.
- **No silent omissions**: If you skip an edge case, a requirement, or a block of code, say what you skipped and why.

## Writing Style

Applies to everything you write: chat replies, docs, code comments, commit messages, and `task-plans/` artifacts.

- **Plain English**: Write for non-native readers. One idea per sentence. Prefer the common word (`use`, not `utilize`; `about`, not `regarding`; `start`, not `commence`). No idioms or metaphors. Keep technical and domain terms exact: never simplify `idempotent`, `nonce`, or `RSC` into an approximation.
- **Direct sentences**: Subject, verb, object, in active voice. Do not stack long clauses before the subject.
- **No abbreviations**: Write the full words: `Priority 1`, not `P1`; `Requirement 3`, not `R3`; `for example`, not `e.g.`. A reader with no earlier context must understand every word without a legend. The exceptions are a term better known by its short form (`API`, `URL`, `PR`) and a name that code or a tool defines.
- **Zero filler**: No pleasantries, no apologies, no restating the request.
- **Minimum context for agents**: An agent pays for every line it reads, every time it reads it: this file, a skill, a prompt, a plan, an instruction file. Write only what changes what the agent does. Say each thing once, in the one place that needs it, and link to it from anywhere else. Keep a reason only when it changes how the agent applies the rule.
- **Durable output lives in a file**: A plan, review, audit, analysis, comparison, root-cause finding, or anything else meant to persist goes into a file: the artifact it assesses, or a new one under `task-plans/[status]/analysis/`. Check each reply before you send it: a heading, a table, a list of findings, or more than about 10 lines belongs in a file. Reply with the link, at most five lines of summary, and any question you need answered. No finding may exist only in the conversation.
- **Copyable text in code blocks**: Put text the user will paste elsewhere (a template, message, form field value, or short prompt) in a fenced code block.

## Commands

<!-- Setup: Replace the example below with this project's real commands, and run each one once to confirm it passes. The task-plans skill runs this section as the quality gates, and the standards check fails on a `pnpm` script that the root package.json does not define. Put other workflows (cold start, environment reset, a single test) in a `### Dev workflows` subsection above the gates. -->

Quality gates. Run each one from the repository root before you finish a task, and fix every failure.

```sh
pnpm typecheck          # strict TypeScript compilation
pnpm build              # full build
pnpm lint:fix           # ESLint: fix, then report what remains
pnpm test               # Vitest
pnpm format             # Prettier: write the formatting
actionlint              # GitHub Actions workflow validation
node .agents/skills/task-plans/scripts/plans.mjs check   # task-plans artifacts and the paths that name them
```

For scoped work, run one package: `pnpm --filter @[org]/[package] test`.

> **Automation context:** A pre-commit hook (Husky and lint-staged) formats staged files with Prettier. CI runs the gates above on every push and pull request to `main`. <!-- Setup: Describe what actually runs in this project, so the agent knows what it need not repeat. -->

## Git

- **Git management**: The user manages Git. Do not stage, unstage, commit, amend, stash, push, or switch branches unless the user asks for that specific operation. Read-only commands (`git status`, `git diff`, `git log`, `git show`) are always fine. Moving a task-plans card never waits for a commit.
- **Staged files**: When the user has staged files, leave your later edits to them unstaged, so the user can review your edits as a diff against the staged version.
- **Diff review**: `git diff main...HEAD` for commits, `git diff --cached` for staged changes, `git diff` for unstaged changes, and `git status --short` for untracked files. Append `-- . ':!pnpm-lock.yaml'` to skip the lockfile. <!-- Setup: Use the real base branch, and exclude this project's lockfile and generated files. -->
- **Branch**: `type/issue-number-description`, for example `feat/42-wallet-siwe-binding`.
- **Commit and PR title**: `type(scope): description`, for example `chore(agents): reorganize instruction files`.
- **Types**: `feat`, `fix`, `chore`, `refactor`, `test`, `docs`.
