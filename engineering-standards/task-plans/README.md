# task-plans script tests

The [`task-plans` skill](../../skills/task-plans/SKILL.md) ships `scripts/plans.mjs`, which lists, creates and checks artifacts. The process itself is in the skill. This folder holds only what must not ship with it.

- [plans.test.mjs](plans.test.mjs) - Black-box tests. Each one runs the script as a child process inside a temporary `task-plans/` tree. Run: `node --test engineering-standards/task-plans/plans.test.mjs` (Node 18 or newer).

The test lives here, not in `skills/task-plans/`, because consumers receive everything inside a skill folder. The `task-plans-tests` job in [`standards.yml`](../../.github/workflows/standards.yml) runs it, then runs `plans.mjs check` on this repository's own artifacts.

One test compares the template that `plans.mjs new` writes with the template in `SKILL.md`. Change both together, or that test fails.
