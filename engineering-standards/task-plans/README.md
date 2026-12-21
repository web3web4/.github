# task-plans: documentation, maintenance and tests

The [`task-plans` skill](../../skills/task-plans/SKILL.md) is a kanban for one repository, kept in git. It ships two scripts over the same files: `scripts/plans.mjs`, the command line an agent uses, and `scripts/board.mjs`, a local web board for a person. Both call the same functions in `scripts/lib/`, which hold every rule; the board's page is in `scripts/board/`. The process itself is in the skill. This folder holds what the skill must not carry, so that no agent loads it: the documentation for people, the maintainer's guide, and the tests.

- [MAINTAINING.md](MAINTAINING.md) - Changing the skill: what an agent loads and when, the line budgets, where the code is, the decisions that hold the design up, and what to check and tell consumers.
- [agents.md](agents.md) - Letting agents work the board with no person at it: what keeps parallel agents safe, the prompts that start a worker and a reviewer, and the commands a person steers with.
- [board.md](board.md) - What a person sees (screenshots in [img/](img/)): the URL and its token, the columns and lanes, many repositories on one board, dragging, the drawer, notes and new cards, stats, and what the board refuses to do.
- [plans.test.mjs](plans.test.mjs) - Black-box tests for the command line. Each one runs `plans.mjs` as a child process inside a temporary `task-plans/` tree.
- [board.test.mjs](board.test.mjs) - Tests for the board. The server is driven over real HTTP, in-process and as a started process; a write is proven by reading the file back. The page's logic is in `scripts/board/view.mjs`, and its Markdown preview in `scripts/board/markdown.mjs`; both have no DOM of their own, so the tests import them directly: the columns, the filters, the lanes, the drop position and the preview are checked without a browser. Cleaning raw HTML needs a real DOM and is checked in the browser only.

Run both: `node --test engineering-standards/task-plans/*.test.mjs` (Node 18 or newer).

The tests live here, not in `skills/task-plans/`, because consumers receive everything inside a skill folder. The `task-plans-tests` job in [`standards.yml`](../../.github/workflows/standards.yml) runs them, then runs `plans.mjs check` on this repository's own artifacts.
