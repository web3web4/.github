# task-plans scripts: docs and tests

The [`task-plans` skill](../../skills/task-plans/SKILL.md) ships two scripts. `scripts/plans.mjs` lists, creates, edits and checks artifacts; it is what an agent uses, and the file that owns the rules. `scripts/board.mjs` is a local web board over the same folders for a person, and it runs `plans.mjs` for every action rather than reimplementing them. The process itself is in the skill. This folder holds what the skill must not carry: the tests, and the human-facing documentation of the board with its screenshots in [img/](img/).

- [board.md](board.md) - What a person sees: the URL and its token, the columns and the category filter, the drawer, `validate`, and what the board refuses to do.
- [plans.test.mjs](plans.test.mjs) - Black-box tests. Each one runs the script as a child process inside a temporary `task-plans/` tree.
- [board.test.mjs](board.test.mjs) - Black-box tests for the board. A real board is started on an OS-assigned port and driven over HTTP; a write is only proven by reading the artifact file back. The page itself is tested by running the inline script the server sends against a stub DOM, so the columns, the filter and the drag rules are checked, not just the endpoints behind them.

Run both: `node --test engineering-standards/task-plans/*.test.mjs` (Node 18 or newer).

The tests live here, not in `skills/task-plans/`, because consumers receive everything inside a skill folder. The `task-plans-tests` job in [`standards.yml`](../../.github/workflows/standards.yml) runs them, then runs `plans.mjs check` on this repository's own artifacts.

One test compares the template that `plans.mjs new` writes with the template in `SKILL.md`. Change both together, or that test fails.
