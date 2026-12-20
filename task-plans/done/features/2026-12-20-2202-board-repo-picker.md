---
created: 2026-12-20 22:02
created_by: 'Copilot SDK in VS Code (Claude)'
summary: 'Board serves many repositories: repo picker, all-repositories overview, free-port fallback'
issue:
pr:
---

## Context

The analysis in [2026-12-20-2156-multi-repo-board.md](../analysis/2026-12-20-2156-multi-repo-board.md) recommends one board server for many repositories. The user chose options A, B and D, with the repository list from a user file, `--repo` flags and an automatic scan of sibling folders. A repository whose vendored skill differs is read-only. With no `?repo=` in the URL, the page opens the repository the server started in.

## Plan

- [x] A: without an explicit `--port`, a busy 8765 falls through to the next free port up to 8775
- [x] B server: the repository list from the start repository, `--repo`, `~/.config/task-plans/repos` (`XDG_CONFIG_HOME` respected) and a scan of sibling folders (`--no-scan` turns it off); `--add` and `--remove` edit the file
- [x] B server: every route takes `repo` by id only; an unknown id is 404; a path from the page is never used to find a repository
- [x] B server: a repository whose vendored `scripts/lib/` differs from the server's is read-only (POST answers 403 with the reason); checked on every request, so `npx skills update` takes effect without a restart
- [x] B server: `by` per repository from its own `git config user.name`, unless `--name` is given
- [x] B server: `GET /api/repos` (id, path, writable, reason, version, counts) replaces `GET /api/version`
- [x] B page: picker in the header, `?repo=<id>` in the URL with the token kept in the fragment, `g` focuses the picker, per-repository read-only mode
- [x] D: `GET /api/overview` and an "all repositories" picker entry that shows doing and review of every repository; a card opens in its own repository; no moves in the overview
- [x] `--help` stays at 25 lines or fewer
- [x] Tests in `board.test.mjs` for each new behaviour
- [x] Docs: `board.md` section on many repositories; `MAINTAINING.md` if a decision changes
- [x] Drive the page in a browser against scratch trees, including phone width
- [x] Gates: `node --test engineering-standards/task-plans/*.test.mjs`, `plans.mjs check`, markdownlint on changed files, consumer ESLint on a copy of `scripts/`

---

## Outcome

One `board.mjs` process now serves every repository a person works in. `lib/` and `plans.mjs` did not change.

- **A.** Without `--port`, a busy 8765 falls through to the next free port up to 8775. A named busy port is still an error (exit 1).
- **B.** The list is the start repository first, then by name: sibling folders with `task-plans/` (`--no-scan` turns the scan off), `--repo PATH`, and `~/.config/task-plans/repos` (edited with `--add` / `--remove`, `XDG_CONFIG_HOME` respected). Started outside a repository, it scans the folder it starts in. Every route takes `repo` by id; an unknown id is 404, and a path is never an id. `GET /api/repos` (id, path, by, writable, reason, version, counts) replaces `GET /api/version`, and the counts are cached per version. `by` comes from each repository's own `git config user.name`.
- **Read-only by skill version.** The server hashes its own `scripts/lib/*.mjs` and the repository's (`.agents/skills/...` or the source `skills/...`). If they differ, or the repository has no copy, every POST answers 403 with the reason. The check runs on every request, so `npx skills update` takes effect without a restart.
- **Page.** A select box beside the title (`g`), `?repo=<id>` in the URL with the token still in the fragment, back and forward between repositories, per-repository read-only, and a tab title per repository. A load for a repository the person has already left is dropped.
- **D.** "all repositories" (`?repo=*`) shows doing and review of every repository, one lane per repository (`view.overview`, `lanesOf(cards, "repo")`). A click opens the card in its own repository. The view never moves a card.

Verified:

- `node --test engineering-standards/task-plans/*.test.mjs`: all pass. New cases cover many repositories by id (twin folder names, a repeated root, unknown id, a path sent as an id, overview content), read-only on a missing or different `lib/` and writable after the copy matches, scan, `--repo`, the remembered list, `--add`/`--remove`, a gone path, the port fallback, and the view functions.
- `plans.mjs check`: OK. markdownlint on the changed Markdown: 0 issues.
- ESLint with the six rules from `MAINTAINING.md`, run on the changed scripts and the test file: clean. Both consumers now ignore `.agents/skills/**`, so the rules were passed inline.
- Browser, against scratch repositories (two writable, one without the skill): picker counts, switching, overview lanes, a click from the overview into the read-only repository (write controls hidden, checkboxes disabled), a move from the page that landed in the right repository only, picker counts following a `plans.mjs set` by an agent, back navigation, `g`, and 390 px width. With one repository the page looks as before (no picker), so the five screenshots in `img/` stay accurate.

### Notes

- Consumers get this only after `npx skills update`. Until then, a board started from the `_.github` source shows them read-only, which is the intended guard. Of the seven repositories under `web3web4/`, four vendor an older skill with no board.
- The scan runs by default, as the user chose. It reads one folder level and skips hidden folders. It does not skip backup copies that hold a `task-plans/` folder; `--no-scan` or a remembered list avoids them.
- `/api/version` is gone. The page of the same skill copy was its only caller; the older copies in `AnalyzicAI.ai` and `privaticai` ship their own page and server together.

### Review

2026-12-20, Copilot SDK in VS Code (Claude), at the user's request. The same agent wrote the card, so a person should read it again.

Accepted. Re-checked: all 13 Plan items against the code; `node --test engineering-standards/task-plans/*.test.mjs` (70 pass); `plans.mjs check` OK; `--help` is 22 lines; `SKILL.md` is 95 lines. A real start from `_.github` listed all seven repositories, marked the four without board scripts read-only, and showed the two vendored copies as writable. A path sent as `repo` answered 404, an empty `repo` opened the first repository, and a POST without the token answered 403. A stale `--repo` path exits 2. No process was left running.

Findings, all fixed: the notes on `/api/version` were too loose and are now exact; the README of `engineering-standards/task-plans/` did not list the many-repository section of `board.md`. No code change was needed.
