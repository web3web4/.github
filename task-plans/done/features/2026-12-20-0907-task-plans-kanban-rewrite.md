---
created: 2026-12-20 09:07
created_by: 'Copilot SDK in VS Code (Claude)'
summary: 'Rewrite task-plans as a kanban: review column, card data (priority, order, blocked, owner, depends, moves), next, notes, stats, and a modular board'
issue:
pr:
edits:
  - date: 2026-12-20 10:50
    author: 'Copilot SDK in VS Code (Claude Sonnet)'
  - date: 2026-12-20 13:50
    author: 'Copilot SDK in VS Code'
  - date: 2026-12-22 16:50
    author: 'reviewer-2'
  - date: 2026-12-22 17:20
    author: 'reviewer-3'
---

## Context

The user asked for the `task-plans` skill to become a full kanban-style system for following up and managing tasks, with a full rewrite of the skill and both scripts.

Real use shows what is missing. `web3web4/privaticai` invented `[P0]`…`[P3]` priority tags and a hand-ordered list inside `todo/scratch.md`, because cards have no priority and no order; the board then reverses that file and breaks the order. Nothing says "this card waits on you". Nothing records when a card moved, so there is no age, cycle time or throughput. A person cannot create a card, reorder the queue, add a Plan item, or edit a file from the board, and the board does not see an agent's move until a manual reload. Work that an agent calls finished goes straight to `done/`, so a person has no column for "finished, not yet accepted".

Decisions taken with the user:

- A `review` column between `doing` and `done`. The agent that did the work reviews it itself before moving it on; a person or another agent accepts it into `done/`.
- Management fields (priority, order, blocked, owner, depends, move history) live in a separate file, not in the artifact, because they help pick and manage work and cost context while doing it.
- The board gains: create a card, edit the whole file, drag to reorder and to change priority, add and promote notes, live refresh, a stats panel, add a Plan item.
- `plans.mjs next` returns the top of the person's ordered queue; an agent uses it only when the user says to take the next one.
- No dependency unless it pays for itself; organise the code into modules.
- Consumers (`privaticai`, `AnalyzicAI.ai`) are not changed in this task.

## Plan

### Model

- [x] Columns: `todo`, `doing`, `review`, `done`, plus `todo/deferred/`. The folder stays the status; existing artifacts stay valid with no migration.
- [x] `task-plans/board.json`: one pretty-printed JSON object keyed by artifact file name (stable across moves, even a plain `mv`), sorted by file name. Fields: `priority` (`critical`, `high`, `medium`, `low`, or none), `rank` (integer, gaps of 1000), `owner`, `blocked` (reason), `depends` (file names), `moves` (`at`, `from`, `to`, `by`). A consumer lists it in `.prettierignore` so no formatter rewrites it.
- [x] Column order: priority, then rank, then oldest first; `done` newest finished first.
- [x] Moving into `review/` or `done/` is refused while `## Outcome` is empty: nothing moves, so nothing is left half-done.

### Code layout (no dependency)

- [x] `scripts/lib/`: `tree.mjs` (root, folders, artifacts, paths), `markdown.mjs` (frontmatter, sections, steps, summary), `state.mjs` (board.json, order, moves; now `card-data.mjs`), `notes.mjs` (todo/notes.md), `check.mjs`, `stats.mjs`, `ops.mjs` (every command as a typed function).
- [x] `scripts/plans.mjs`: argument parsing and printing only. `--help` 25 lines or fewer.
- [x] `scripts/board.mjs`: HTTP server that calls the same `ops.mjs` functions in-process, so the board and the command line cannot disagree. Serves a fixed list of its own asset files, never a repository file.
- [x] `scripts/board/`: `index.html`, `board.css`, `view.mjs` (pure: filter, sort, columns, ages, Markdown renderer; unit-tested in Node), `app.mjs` (DOM, events, drag, polling).
- [x] ESLint-clean under a consumer's rules (`eqeqeq`, `prefer-const`, `no-empty`, `no-unused-vars`), because consumers lint `.agents/skills/`.

### Commands

- [x] Keep `list`, `show`, `new`, `move`, `edit`, `step`, `check`; `list` adds `review` and marks priority and blocked.
- [x] New: `set` (priority, owner, blocked, depends), `order` (before, after, top, bottom), `step PATH add TEXT`, `write` (whole file from stdin), `next`, `stats`, `notes` (list, add, drop, promote).
- [x] `--sha` on every content write; exit 3 when the file changed since it was read and nothing was written.
- [x] `check`: `review/` needs an Outcome like `done/`; `board.json` parses, names artifacts, uses valid values; `depends` names an artifact.

### Board

- [x] Columns notes, todo, doing (WIP limit with `--wip`), review, done (folded), deferred (rail). Priority lanes, drag to reorder and across lanes, drag across columns.
- [x] Card: priority, summary, category, age in column, Plan progress, owner, blocked, waiting on dependencies, issue, pr.
- [x] Drawer: move buttons, board fields, frontmatter fields, Plan with add, move history, file preview with an edit mode guarded by sha.
- [x] New-card dialog; notes add, drop and promote; stats panel; validate; live refresh by polling a version fingerprint; `/`, `n`, `Esc`; phone layout.

### Process, docs, tests

- [x] `SKILL.md` rewritten around the kanban: columns, board state, Procedure 0 (name kept: the template and consumers cite it), create, move, implement, self-review into `review/`, accept into `done/`, `next`. Template in step with `new`.
- [x] `tests/task-plans/`: `plans.test.mjs` and `board.test.mjs` rewritten; `docs/task-plans/README.md` and `docs/task-plans/board.md` rewritten; screenshots re-shot from a fresh fixture.
- [x] Adoption: `adoption/AGENTS-template.md` (statuses, the `review` hand-over), `adoption/AGENTS-init.md` (scaffold `review/`), `prompt-library/adoption.md` checked; this repository's `AGENTS.md` and `README.md`.
- [x] Gates: `node --test tests/task-plans/*.test.mjs`, `plans.mjs check`, markdownlint on changed Markdown, `actionlint`, ESLint compatibility run, a browser pass over the board.

### Fresh-eyes review and unattended agents

Added after the user asked for a second review of all the work, and for agents to be able to work the board with no person at it.

- [x] Bug: returning a card from `review` to `doing` made the reviewer its owner. Taking a card from `todo/` or `deferred/` makes the mover the owner; a returned or reopened card keeps its author.
- [x] Bug: nothing serialised writes, so two agents writing `board.json` or `todo/notes.md` at once could lose a change. Every write now runs under `lib/lock.mjs`: an `O_EXCL` lock file holding the writer's PID, re-entrant inside one process, taken over when its process is gone or it is older than 30 s. `task-plans/.board.lock` is git-ignored so a lock left by a crash never reaches another clone.
- [x] Bug: `set --depends` accepted a loop, so two cards waited for each other forever. It is refused.
- [x] Bug: a slug that also names a folder in the working directory (`docs`) was taken as a path and rejected. Only a file counts as a path.
- [x] Bug: the drawer re-sent every board field on save, overwriting what an agent had set meanwhile, and failed once a dependency was in `done/` (a done card's slug no longer resolves). It sends only the changed fields, and shows a done dependency by its file name.
- [x] Bug: a live refresh wiped a note being typed, closed the drawer when an agent moved its card, and ignored changes to board fields. The note box keeps its text and focus, the drawer follows its card by file name and redraws on any change, except while a drawer field is being typed in.
- [x] `next` for unattended work: `--by` resumes a card the worker holds and can continue (returned, or unblocked) before the top of `todo/`; `--claim` takes the card in the same locked step; `next review` gives a reviewer the top card someone else wrote and records it as `reviewer`, which leaving `review/` clears.
- [x] `list` shows `@owner` and the reviewer; `move` to the column a card is already in names who holds it.
- [x] `SKILL.md`: one `<name>` for every `--by`, a "Working without a person at the board" section (worker loop, reviewer loop, limits, the person's commands), a Procedure 0 case for it, Procedure 5 through `next review`.
- [x] `skills/task-plans/autonomous.md`: what keeps unattended agents safe, the prompts that start a worker and a reviewer, and the commands a person steers with. Linked from the skill and `docs/task-plans/board.md`; the adoption template and this repository's `AGENTS.md` name the exception to "never pick work".
- [x] Tests: claims by six processes at once get six different cards; a dead or old lock is taken over and a live one is waited for; owner kept on return; reviewer loop; resume before claim; dependency loop refused; slug that names a folder.
- [x] Verified end to end with commands only: two workers claiming, a card held back by its dependency, block → answer from the command line → resume, own work refused for review, a returned card going back to its author. In the browser: a drawer save that keeps an agent's concurrent change, a note that survives a redraw, a drawer that follows its card.

### Third pass: what a person sees after leaving agents alone

- [x] `plans.mjs log [-n N]` and a "Latest moves" list in the board's stats dialog (also in `stats`): the recorded moves across every card, newest first, with who made them. Without it, a person who comes back to a board agents worked on has only each card's own history.
- [x] A card held by an agent that stopped: nothing takes it from the owner, by design. `SKILL.md` and `agents.md` now say how a person frees it (same name resumes, `set --owner`, `move CARD todo`, `set --reviewer ""`); a test covers the hand-over to another worker.
- [x] The stale-lock takeover re-checks the lock file's identity right before it deletes it, so a run that already replaced the dead lock keeps its new one.

### Fourth pass: context cost, intuitive commands, maintainer docs

Measured first: `SKILL.md` was 16 KB and every agent that touched a task read all of it, including the unattended loops, the person's commands (also in `agents.md`) and a 30-line template that `plans.mjs new` writes anyway.

- [x] `SKILL.md` cut to 9.8 KB / 100 lines: no sentence appears twice (the blocked rule is in Procedure 3 only; the `next` rule is in Procedure 0 only), the person's commands are gone (they are in `agents.md`), and the template is a five-line "Artifact shape" instead of a copy that had to be kept in step with the script.
- [x] The unattended worker and reviewer loops moved to `skills/task-plans/autonomous.md`, which Procedure 0 points to for that one case. An agent doing one task never loads it.
- [x] Always-loaded text shortened: the skill `description`, and the "board is state" bullet in `AGENTS-template.md` and this repository's `AGENTS.md` (Procedure 0 already holds the detail).
- [x] Maintainer knowledge moved out of every agent's context: `docs/task-plans/MAINTAINING.md` (what loads when, line budgets, module map, design decisions, change checklist, consumer effects, checks). The long task-plans bullet in `AGENTS.md` is now a pointer to it. Nothing in `docs/` or `tests/` is vendored into a consumer.
- [x] A test enforces the budgets (description ≤ 400 characters, `SKILL.md` ≤ 110 lines, `autonomous.md` ships) and that `SKILL.md` names every heading the template has; it replaces the test that compared two copies of the template.
- [x] Intuitive errors: an unknown command lists the commands; a wrong argument count prints the usage line, taken from `--help`, so the two cannot disagree.
- [x] Found while verifying: a stats test failed at some hours of the day because it hard-coded `10:00`; it now uses the current time. `board.md` said the page is three files; it is four.

### Fifth pass: a review of the whole change

- [x] Bug: a `board.json` that could not be read (a git merge marker, a card named twice, an unknown field) was dropped or merged by the next write, silently losing a card's move history. Every write now refuses first and prints the bad lines (`readStateForWrite`), and changes nothing.
- [x] Bug: a card still marked `blocked` when it entered `review/` was never offered by `next review`, and one a reviewer returned could not be resumed by its author. A move into `review/` or `done/`, or out of `review/`, clears `blocked`.
- [x] A card could reach `review/` or `done/` with the template's Context and `Step 1` untouched. `move` refuses it and `check` reports it; a card in `todo/` or `doing/` is a draft and may.
- [x] A move validated `--by` after the file was renamed; it is validated before.
- [x] Tests for all three; `--help` still 25 lines.
- [x] Audit against the three principles in `MAINTAINING.md`. Minimum context: `SKILL.md` lost text an agent would not act on (the install command, the Node fallbacks, the lock and Node-version remarks, the `Columns` bullets that repeated the intro, the reviewer's `next` line that `autonomous.md` already holds) and the `description` lost its person-facing clause. Smooth without a person: worker and reviewer loops run on a scratch tree with two workers and no browser; every refusal exits 1 and names the fix. Intuitive: a wrong command, option, status, category, ref and a missing `--by` or argument each print what to type next, and a plain `mv` stays valid (`check` reports a missing Outcome). No behaviour change.

### Sixth pass: naming

Four names made a reader stop and look something up. Each is renamed everywhere — scripts, board, docs, tests, this repository's own files. Nothing else changed in behaviour.

- [x] Priority levels are words: `critical`, `high`, `medium`, `low`, or none. `P0`–`P3` read as noise, and a person had to learn which number was urgent. `set --priority`, the `[...]` tags in notes, the board's lanes, chips and filter buttons, `stats` and every message now speak the words; the board's CSS classes follow them.
- [x] `todo/scratch.md` was renamed `todo/notes.md`, and its heading is `# Notes`. "Scratch" described a rough draft; the file holds the small items that will never need a card, and everyone calls them notes.
- [x] A card is named `CARD` in help, usage and messages. `REF` asked what a "ref" was, and the same thing is a card on the page, in `SKILL.md` and in the docs.
- [x] `task-plans/board.jsonl` was renamed `task-plans/board.json`: one pretty-printed JSON object keyed by card file name, instead of one line per card. A line-per-card file no formatter or diff tool likes is a strange thing to commit; a consumer lists `task-plans/board.json` in `.prettierignore` so Prettier leaves the indentation alone (`AGENTS-init.md` adds the line).
- [x] Because one JSON document can hold a card twice without `JSON.parse` noticing, `state.mjs` scans the text for duplicate card names and refuses a write over one, alongside the git-merge-marker case from the Fifth pass. `check` reports both.
- [x] Both test files rewritten for the new names, plus cases for a board file that does not parse and a card named twice.
- [x] Verified: `node --test tests/task-plans/*.test.mjs` green, `plans.mjs check` OK in this repository, `privaticai` and `AnalyzicAI.ai`, markdownlint clean on changed Markdown, `actionlint` clean, ESLint under `privaticai`'s rules with no error. End to end in a scratch tree: `notes add`, `notes promote` with a `[High]` tag, `set --priority HIGH` normalised to `high`, `order --top`, `stats`, a second promote of a removed note exiting 2, and the board serving cards while refusing to serve `board.json`.

### Seventh pass: identity and storage

This pass replaces the single `board.json` and the name-only identity described above.

- [x] One data file per card, `task-plans/card-data/<card file name without .md>.json`, with a generated `README.md` that says what the folder holds. The code module is `lib/card-data.mjs`. Branches conflict only when both changed the same card. The duplicate-key scanner and the sort order of the single file are gone. A leftover `board.json` is reported by `check` and blocks every write.
- [x] The harness session id (`COPILOT_AGENT_SESSION_ID`, `CLAUDE_CODE_SESSION_ID`, `CODEX_THREAD_ID`, joined when several are set) is recorded on each move and beside `owner` and `reviewer`. `next` gives a session its own held card back; `--resume` takes over one held under the same name by another session.
- [x] Review compares session ids when both sides have one, and names otherwise.
- [x] Bug: a reviewer's held card was offered again while blocked, so a reviewer loop could not get past it.
- [x] This repository's `board.json` converted, with identical content.
- [x] Verified: all tests green with and without a session id in the environment, `plans.mjs check` OK, markdownlint and `actionlint` clean, and the new script refuses an unconverted consumer tree with the conversion instruction.

### Eighth pass: independent review

A separate agent that had not written the code reviewed the scripts, reproduced each defect in a temporary tree, and reran the reproductions after the fixes.

- [x] A write to one card deleted the data of any card outside the scanned folders. A write now touches only the cards it changes.
- [x] A card renamed during a read crashed `list`, `show`, `stats`, `log`, `check` and the board. Reads now list again.
- [x] A move next to a neighbour that had left the column renamed the card and then refused. The neighbour is checked first, and the rename is undone if the card data cannot be written.
- [x] A move into `doing/` without `--by` kept the previous owner. A card taken from the queue now has the mover or no owner.
- [x] An earlier author could review a card that someone else handed over later. Everyone who took it or handed it over is excluded.
- [x] A change of category cleared the reviewer and the blocked reason. It now leaves the card data alone.
- [x] Two waiters could both remove a stale lock. Removal is serialised and re-reads the lock.
- [x] A folder that could not be read, or a file that vanished, failed a move after it had happened.
- [x] The board could not open a card whose relative path also existed in the folder it started in.
- [x] Invalid card data crashed `list`, or was ignored without a word. Reads warn and keep the valid fields; `next` offers nothing.

## Rationale

- **Separate data files, not frontmatter.** The user's point: an agent working on a task needs Context and Plan, not its rank or its move log. A file named after the card survives every move and costs an agent nothing unless it asks.
- **Data apart from the cards, not beside them.** A `.json` next to each card is easier to discover, but it doubles the entries in every column, a plain `mv` of the card leaves it behind, and git does not reliably follow the rename of a tiny file. In a test where one branch moved a new card and another changed its priority, the side-by-side layout ended in a conflict with a data file left in the old folder; with a fixed folder git merged it.
- **The folder is `card-data/`.** `card` says there is one file per card, and `data` still fits when more is stored. `board` would point at the web page, and `meta` or `additional` would suggest frontmatter or something safe to delete. A generated `README.md` in the folder says what it holds.
- **One data file per card.** Only the script should edit card data, and a git conflict is what forces a person to. In a simulation of one slug-ordered JSON file (400 `git merge-file` runs per size), two branches that each added a card conflicted 26% of the time at 5 cards, 9% at 20 and 4% at 60; changes to neighbouring cards never conflicted. Separate files never conflict for different cards. The cost is one small file per card, kept after `done`. Consumers exclude `task-plans/card-data/` from Prettier so the script controls the indentation.
- **Name plus session id.** A name is shared by every session of one model. A session id changes on restart, means nothing to a person, and can be shared by subagents. Each covers what the other cannot.
- **No library.** The scripts run with plain `node` in every consumer, with no install. A dependency would mean vendoring a bundle into the skill and every consumer's drift check. Splitting into modules gives the structure without the cost.
- **In-process board.** The board used to spawn `plans.mjs` per action to keep the rules in one place. A shared `ops.mjs` keeps one owner of the rules and removes a process per request, which matters once the page polls for live updates.
- **Refuse, don't half-move.** A move into `review/` or `done/` without an Outcome used to succeed and then fail `check`. Refusing first follows "nothing leaves partial output".

---

## Outcome

The skill is now a kanban for one repository. A card is still one Markdown file and its folder is still its column, so every existing artifact stays valid with no migration. What is new:

- **A `review` column.** The author reviews its own work (Procedure 4) and hands it over; a person or another agent accepts it into `done/` or returns it to `doing/` with the findings as new Plan items (Procedure 5). `move` refuses `review/` and `done/` while `## Outcome` is empty, and nothing moves.
- **Card data in `task-plans/card-data/`**, one file per card, kept out of the artifact: priority, rank, owner, reviewer, their session ids, blocked, depends, and every move with its time and author. Only the script writes it. A deferred card remembers the category it came from.
- **New commands**: `set`, `order`, `next`, `stats`, `write`, `step CARD add`, `notes` (list, add, drop, promote), `--sha` on every content write with exit code 3, and a card named by path, file name or slug.
- **Code in modules, no dependency**: every rule is in `scripts/lib/` (`tree`, `markdown`, `state`, `notes`, `check`, `stats`, `ops`); `plans.mjs` and `board.mjs` only parse and print or answer HTTP. The board calls `ops` in-process instead of spawning `plans.mjs`, and serves its page as four static files under a strict content security policy.
- **The board**: priority lanes, drag to move and to reorder (dropping next to a card takes its priority), WIP limit, ages, blocked and waiting flags, a drawer with board fields, order buttons, Plan with add, move history and a whole-file editor, a new-card dialog, notes add/drop/promote, a stats dialog, live refresh by polling a fingerprint, a read-only mode that hides every write control, and a phone layout.

Agents can also work the board with no person at it: workers and reviewers loop on `next --claim --resume` under their own names, writes are serialised by a lock, and a person steers with commands alone ([autonomous.md](../../../skills/task-plans/autonomous.md)). A second, fresh-eyes review found six bugs, all fixed and listed in the Plan. A later pass cut the skill an agent reads and moved everything only a maintainer needs to `docs/task-plans/MAINTAINING.md`.

Verified: `node --test tests/task-plans/*.test.mjs` green, `local-llm` tests green, `actionlint` clean, markdownlint clean on every changed Markdown file, `plans.mjs check` OK on this repository. The scripts pass ESLint under `privaticai`'s rules (consumers lint `.agents/skills/`). The board was driven in a browser over a scratch tree and a fixture: drag across columns and within one, refusal into `review/`, live refresh after a command-line move, promote, stats, the edit conflict (text kept, save refused), read-only mode, and a 390 px viewport. The screenshots in `docs/task-plans/img/` come from a fresh fixture.

Reviewer-1 changed stale-lock handling so a live process keeps the lock regardless of file age. The lock test now starts a live lock with an old timestamp and proves the second writer waits.

### Notes

- **Consumers were not changed**, as agreed. The new `check` passes unchanged on both `privaticai` and `AnalyzicAI.ai`, so their CI stays green after `npx skills update`. Their `AGENTS.md` still says "move to `done/`" and "Status is `todo`/`doing`/`done`", which contradicts the new Procedure 4; they need the template's new "Hand over verified work for review" bullet and the `review` status when they update. `privaticai`'s prioritised block in `todo/scratch.md` can now be promoted into prioritised cards from the board, once that file is renamed `todo/notes.md` and its tags are words.
- **Behaviour changes to name in the commit message**: the default `list` adds `review` and uses board order (priority, rank, oldest first) instead of newest first; a bare slug now names an artifact; `move` into `review/` or `done/` without an Outcome is refused instead of moving and failing `check`; `check` gains rules for `review/` and for the board state; the board's `validate` is a read and works without the token. **Breaking:** `task-plans/board.json` became `task-plans/card-data/`. `privaticai`, `realestate-tokenization`, `md-doc-forge` and `saudi-realesate-tokenization-license` hold a `board.json`: when each updates the skill, convert it and change the path in `.prettierignore`. Until then their CI runs their old copy and stays as it is.
- **Left out on purpose**: a timestamped `## Log` section (not chosen), labels beyond category and priority, and due dates. The WIP limit is a board flag only, because it is a display choice, not a rule `plans.mjs` enforces.
- This repository had no `.gitignore`; it now has one line, `task-plans/.board.lock`, the same line `AGENTS-init.md` adds in a consumer.
- Two findings parked in `task-plans/todo/notes.md`: a `data-*` flag on a container colliding with a `closest()` selector, and a `display` rule beating the `hidden` attribute.

### Review

2026-12-20, a second reviewer reading every changed file and driving the scripts in a scratch tree. Verdict: accept, after the fixes in "Fifth pass".

- Read in full: `ops`, `state`, `lock`, `tree`, `markdown`, `check`, `notes`, `stats`, `plans.mjs`, `board.mjs`, `view.mjs`, `app.mjs`, `SKILL.md`, `autonomous.md`. Server: loopback host check, a token header that a cross-site page cannot send, a fixed asset list and a strict content security policy. The page escapes every value, including attributes.
- Fixed here: the three defects in "Fifth pass".
- Left as it is: a reviewer can still accept its own card by using the author's name, because a rule on names would block one person who uses the command line for both steps; the rule stays in Procedure 5. The page polls every 2.5 s, which is enough for one person and a few agents.
- Verified: `node --test tests/task-plans/*.test.mjs` and the `local-llm` tests green, `plans.mjs check` OK in this repository, `privaticai` and `AnalyzicAI.ai`, markdownlint clean on changed Markdown, `actionlint` clean, ESLint under `privaticai`'s rules with no error.

A third reviewer checked the renames in "Sixth pass" against the three principles, reading `SKILL.md` and `MAINTAINING.md` as a new agent. Verdict: accept.

- The four names were the last places where a reader had to translate before acting. Nothing in what an agent loads now needs a glossary: `CARD`, `notes.md`, `board.json` and the priority words say what they are.
- One document instead of one line per card costs nothing and reads correctly in a diff and in the drawer's history. `check` reports the two ways that document can be broken, and a write over either is refused rather than repaired.
- The five screenshots were retaken from a scratch fixture of twelve cards, so the lanes, chips, filter buttons, promote dialog and stats dialog all show the priority words. Nothing else in the page changed shape.

2026-12-22, reviewer-1.

Verdict: ship.

- The implementation solves the stated problem: it separates durable card content from management state, adds review hand-off, and exposes one command-line and board rule set.
- Fresh unit tests pass and the 72 task-plans tests cover concurrency, locks, dependency cycles, stale board state and conflict writes.
- A lock older than 30 seconds belongs to a live process. I changed stale takeover to wait for a live PID and remove it only when the process is gone or the file is empty and old.
- The lock test now starts a live lock with an old timestamp and proves the second writer waits instead of stealing it.
- The board's write controls rely on loopback binding and a per-run token. The server must keep using both: exposing loopback with a printed token is weaker than an authorization boundary, but it is appropriate for a local person and agent tool.
- I changed stale layout names and test paths in this card to match the repository after the later layout rewrite.

2026-12-22, reviewer-2.

Verdict: ship.

- I checked the review against the implementation and ran the task-plans and adoption tests, `plans.mjs check`, Markdown lint, and `actionlint`. The checks pass.
- The separate state file, lock, command and board rule set are coherent. Writes refuse corrupted state instead of merging or dropping it, and dependency cycles, stale locks and content conflicts are covered.
- The lock remains a process-level file lock. A person should run the board and agents on the same machine and let the lock settle; no distributed coordination is claimed.

2026-12-22, reviewer-3.

Verdict: ship, after these fixes.

- `next --claim` gave a new session the card another session was working on, ahead of the queue. Agents name themselves after their model, so sessions share a name. This also broke the decision that `next` returns the top of the queue. Resuming is now `--resume`, which only the unattended loops pass.
- An agent could claim the review of its own work when the card's owner had another name. The owner and whoever handed the card over are now both excluded.
- A reviewer who returned a card with no owner became its owner. Whoever handed it over now owns it. I corrected the owner of the template card.
- Two branches that each added a card always conflicted in `board.json`, and every write was then refused. Entries are now written in slug order, so they conflict only when both new slugs fall in the same gap. An existing board is re-sorted once, on its next write.
- The request `GET //[` ended the board server.
- The header of `lock.mjs` still said that an old lock is taken over.

Checked: the tests, `plans.mjs check` here and in the five consumer repositories, Markdown lint, `actionlint`, and the board in a browser on a scratch tree with a hostile card. The workflows have not run on GitHub.

Open: one state file per card would end merge conflicts between different cards. It changes a format that consumers already hold, so it is the person's decision; the "Seventh pass" records it.

2026-12-23, reviewer-3. The person asked about using the full file name as the card's id and the harness session id as the worker's identity, then chose to build both changes proposed (the "Seventh pass").

- The file name already is the id: state and `depends` store it. The slug stays as a short way to type an open card.
- reviewer-3 wrote this pass, so it needs another reviewer.
- Not checked: whether Claude Code or Codex subagents share their parent's session id. A subagent here gets its own. Where it is shared, a reviewer subagent is refused its parent's cards, and two subagents under one name can get each other's card.
- Session ids are now committed with the card data. They are random ids, not personal data.

2026-12-23, reviewer-3, closing the card at the person's request.

Verdict: accept.

- The person asked reviewer-3 to review its own work and close the card. An independent agent reviewed the scripts; what it found is in the "Eighth pass".
- Checked after the last fix: all tests, `plans.mjs check`, Markdown lint, `actionlint`, ESLint under the rules consumers apply, and the board in a browser on a scratch tree: saving fields, a refused move, a change made from the command line, validate, and a 390 px width.
- Not checked: the workflows on GitHub; Claude Code and Codex subagent session ids; the two timing races (stale lock, vanishing file) have no test.
