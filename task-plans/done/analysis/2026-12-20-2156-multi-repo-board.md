---
created: 2026-12-20 21:56
created_by: 'Copilot SDK in VS Code (Claude)'
summary: 'One board for many repositories: a repo picker instead of one server and one port per repo'
issue:
pr:
---

## Context

`board.mjs` serves one `task-plans/` tree. It finds the tree from its working directory (`findRoot(process.cwd())`) and listens on port 8765. A person who works in several repositories must start one server per repository and pass `--port N` to each one after the first. Each server prints its own token, so each repository needs its own terminal, tab and URL. The user asked for suggestions, and proposed a project picker that shows the selected project's cards.

Facts from the code and the machine on 2026-12-20:

- Every function in `scripts/lib/ops.mjs` takes `root` as its first argument. No module keeps a root in global state. The lock (`lib/lock.mjs`) is a file inside each root. One process can serve many roots with no change to `lib/`.
- `board.mjs` binds the root in one place: `routes(root, …)` in `createApp`. The page sends every request through one `api()` helper in `board/app.mjs`.
- `--name` comes from `git config user.name` of the one repository. That value can differ per repository.
- Under `~/repos/web3web4/` seven repositories have a `task-plans/` folder: `AnalyzicAI.ai`, `_.github` (the skill source), `gmbh-ug`, `md-doc-forge`, `privaticai`, `realestate-tokenization`, `saudi-realesate-tokenization-license`. Only `AnalyzicAI.ai` and `privaticai` vendor the board, and only those two have a `scripts/lib/` identical to the source. Of the consumers, only `privaticai` has a `review/` folder. The other four consumers use an older version of the skill.

## Plan

- [x] Read `board.mjs`, `board/app.mjs`, `lib/ops.mjs`, `lib/tree.mjs`, `lib/lock.mjs` and `engineering-standards/task-plans/board.md`
- [x] Check which sibling repositories have `task-plans/` and which skill version each one vendors
- [x] Compare the options and recommend one
- [x] The user chooses the option and answers the open questions under Notes

## Rationale

The skill version gap decides the design. One server uses one copy of `lib/`. If it writes into a tree that another version of the skill manages, the two versions can disagree about `board.json`, folder names or the template. `plans.mjs` in that repository would then report problems that the board created. So the server must know, for each repository, whether its vendored `lib/` matches the server's own, and must not write where it does not.

---

## Outcome

### Options

**A. Free port by default (small fix).** On `EADDRINUSE`, try the next port up to 8775 and print the one it took. Nothing else changes. This removes the error, but the person still keeps one server, one terminal and one token per repository. Worth doing in any case: it also covers a second board for the same repository.

**B. One server, many repositories, with a picker (recommended).** One process serves a list of trees.

- **Where the list comes from.** The repository the server starts in, plus every `--repo PATH` flag, plus a user file `~/.config/task-plans/repos` (one absolute path per line). `board.mjs --add PATH` and `--remove PATH` edit that file, so a repository is registered once and later starts show it. This analysis proposed no automatic scan, because a scan finds backups and experiments that nobody chose. The user decided otherwise (see Decision): the scan is on by default.
- **Identity.** Each repository gets an id: the folder name, with a suffix when two collide. The page shows the id and the full path as a tooltip. A request names a repository by id only. The server maps the id to a root from its own list and never accepts a path from the page, so the page cannot reach a folder that was not registered.
- **API.** Every route takes `repo` (query for GET, body field for POST). A new `GET /api/repos` returns, for each repository: id, path, `by` name, whether it is writable, and counts for `doing`, `review` and `blocked`. The version of each repository is part of `/api/repos`, so the page polls that one route for both the picker counts and the change check.
- **URL.** `/?repo=<id>#<token>`. The token stays in the fragment, as now. A person can bookmark one URL per repository, and all of them share the one token of that server run.
- **Picker.** A select element in the header, left of the title, with the counts beside each name (`privaticai · 2 doing · 1 review`). Changing it updates the URL, closes the drawer, and clears the filters, because categories differ per repository. The key `g` opens the picker.
- **Per-repository values.** `by` comes from `git config user.name` in each repository unless `--name` is given. `--wip` stays one value for all.
- **Version check.** At start and on every `/api/repos` call, the server hashes the repository's `.agents/skills/task-plans/scripts/lib/*.mjs` and compares it with its own `lib/`. A repository with a different hash, or with no vendored skill, is **read-only** on the board, and the picker shows `older skill: run npx skills update`. The skill source (`_.github`, where `lib/` lives under `skills/`) counts as a match. This reuses the existing read-only mode of the page, so no new page state is needed.

Cost: about 80 lines in `board.mjs`, about 60 in `app.mjs` (picker, `repo` on every call, URL), a few lines in `index.html` and `board.css`, tests in `board.test.mjs` for id mapping, unknown id, path refusal and read-only on hash mismatch, and a new section in `board.md`. `lib/` and `plans.mjs` do not change.

**C. Attach to a running board (later, on top of B).** When `pnpm board` starts and a board already answers on the port, the new process adds its repository to that server and prints its URL, instead of starting a second server. That needs a way for the second process to prove it may write: the first server would write its port and token to `~/.config/task-plans/board-run.json` with mode `0600`, and the second reads it and calls `POST /api/repos`. It also needs a check that the running server is a task-plans board, not another program on 8765. It adds a file that holds a secret and a server whose list changes at run time. With B and the `repos` file, the person starts one board once and sees all repositories, so C solves little that B does not.

**D. Cross-repository overview (later, on top of B).** A first picker entry, `all`, that shows only `doing` and `review` of every repository, each card tagged with its repository. A person who runs agents in several repositories at once can follow all of them on one screen. Moves and drags stay inside one repository, so nothing crosses a tree.

### Recommendation

Do **A** and **B** in one change. A is a few lines and useful alone. B is the picker the user described, and the code already allows it: only `board.mjs` and the page change. Keep **C** and **D** as notes until B has been used for a while.

### Notes

Open questions, the answer proposed, and what was decided:

1. **List source.** The `repos` file plus `--repo` flags, no automatic scan? *Proposed: yes. Decided: the file, the flags and a scan of sibling folders.*
2. **Repositories with an older skill.** Show them read-only, or hide them? *Proposed and decided: read-only with the update hint, so the person sees why and can fix it with `npx skills update`.*
3. **Default when no repository is selected in the URL.** *Proposed and applied: the repository the server started in.*
4. **Overview D.** Part of this change or a note for later? *Proposed: a note for later. Decided: part of this change.*

### Decision

The user chose on 2026-12-20:

- Build **A**, **B** and **D** in one change.
- The repository list comes from the `repos` file and `--repo` flags, **and** from an automatic scan by default. The scan reads the folder that holds the repository the server starts in, and adds every sibling folder that has a `task-plans/` folder. `--no-scan` turns it off. This overrides the proposal above to skip the scan.
- A repository with another skill version is shown read-only with the update hint.
- No `?repo=` in the URL opens the repository the server started in (question 3 was left unanswered; the proposed default applies).

The implementation is tracked in its own card, `board-repo-picker`.

### Review

2026-12-20, Copilot SDK in VS Code (Claude), at the user's request. The same agent wrote the card, so a person should read it again.

Accepted. Checked against the code: the facts in Context hold (`ops` takes `root` first; seven repositories carry `task-plans/`; two have a `lib/` identical to the source). The shipped design follows the Decision, including the scan, the read-only guard and the overview. Findings, all fixed in this card: Options B and the Notes still held the pre-decision answers (no scan, a `/api/version` poll, overview as a later note); they now state what was decided. Options C is the one option not built; it stays a candidate and no card tracks it.
