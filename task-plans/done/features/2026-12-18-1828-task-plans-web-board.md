---
created: 2026-12-18 18:28
created_by: 'Copilot (Copilot SDK in VS Code)'
summary: 'Board UI over task-plans folders: JSON and edit commands in plans.mjs plus a zero-dependency local web board shipped with the skill'
issue:
pr:
---

## Context

`plans.mjs list` prints one line per artifact. That is enough for an agent and too little for a person who wants the state of the work at a glance: what is open, what is moving, which `Plan` items are still unchecked. A kanban-style board over the folders (columns `todo` / `doing` / `done`, plus `deferred`) makes that visible and lets a person do the mechanical things a board is good for: move an artifact between folders, tick a `Plan` item, fix a frontmatter field.

The board must work in every repository that vendors this skill, so it ships with the skill and reads the folders `plans.mjs` already reads. No framework, no package manifest, no build step: the folders stay the only status, and the script stays the only writer.

## Plan

### Machine interface in `plans.mjs`

- [x] `list --json` prints the artifact index as JSON: `status`, `category`, `file`, `path` (root-relative, `/` separated), `slug`, `created`, `createdBy`, `summary`, `issue`, `pr`. Same status arguments, `-n` and sort order as the plain list.
- [x] `show <path>` prints one artifact as JSON: the index fields, `content` (the whole file) and `sha` (hex sha256 of the file bytes). Accepts the same path forms `check FILE` accepts.
- [x] `move <path> <status> [--category <name>]` moves the file with `rename`, keeps the filename, never uses `git mv`, then runs the existing stale-path check on the moved artifact and prints what it reports. Exit 1 with an explanation when stale paths remain — the move is done, because the folder is the status and it already changed. Refuses a target folder that already holds that file name.
- [x] `edit <path> [--summary TEXT] [--issue N] [--pr N]` rewrites only those frontmatter scalar lines, keeps every other line byte-for-byte, quotes with the existing `yamlString`, refuses a multi-line `--summary`, and never writes a `status` field.
- [x] `step <path> <n> [done|open]` sets the nth `- [ ]` / `- [x]` item inside `## Plan`. Counts only checkbox lines that `prose()` leaves alone, so a checkbox inside a fenced code block is neither counted nor changed. With no `done`/`open` it reports the current state.
- [x] Every write command prints the `OK` / problem line shape the existing commands use and keeps the current meaning of exit codes 0 / 1 / 2.

### The board: `skills/task-plans/scripts/board.mjs`

- [x] Zero dependencies, Node 18+. Starts a local HTTP server, prints one line `task-plans board  http://127.0.0.1:<port>/#<token>`, stops on Ctrl-C. Binds `127.0.0.1` only; `--port` chooses the port; it never opens a browser.
- [x] Runs `plans.mjs` as a child process for every command (spawn, capture stdout and exit code) so the rules stay in one file. The board never writes into `task-plans/` itself.
- [x] Access check: only a loopback `Host` is answered at all, and every write must carry the token; a write without it gets 403. This is what stops another page in the same browser from POSTing to a localhost port. A read does not need the token, so the same board can be opened read-only.
- [x] Endpoints: `GET /api/board` (the `list --json` index and a `check` summary), `GET /api/artifact?path=` (the `show` object), `POST /api/move`, `POST /api/step`, `POST /api/edit`, `POST /api/check`. Each `POST` body carries `path` and `sha`; a mismatch with the file on disk returns 409 with the current content, so an edit made in an editor is never overwritten.
- [x] Path validation: an artifact is addressed only as `<status>/<category>/<file>.md` matching the script's `NAME` pattern. Anything else is 400. No endpoint accepts a filesystem path.
- [x] One HTML page, inline CSS and JS, no external asset and no CDN. Columns `todo`, `doing`, `done`, plus `deferred` when that folder exists. Card: summary, category, age from the filename timestamp, `issue` / `pr` when set. `done/` is collapsed by default and searchable, because it grows without bound.
- [x] Details drawer: `Plan` items as real checkboxes (`POST /api/step`), the other sections rendered from the file, `summary` / `issue` / `pr` editable, buttons for the next status. All file text is escaped before insertion; the renderer handles headings, fenced code, emphasis, links and list items, and nothing else.
- [x] The `check` result for a moved or edited artifact is shown as part of that action. A failed `check` is reported as a failure, never as a success.
- [x] Usable on a phone: columns stack, the drawer becomes a full screen, controls stay keyboard reachable, drag is only a shortcut for the buttons that do the same thing.

### Every category, plus the two things that are not tracked work

Added after the first board was driven against a real tree, where only one category was visible and the pile of un-planned points was nowhere.

- [x] Categories come from the tree: `GET /api/board` returns `categories`, the sorted folder names under `todo/`, `doing/` and `done/` (`todo/deferred/` is a status, so it is never a category). Nothing in the page names a category.
- [x] A chip per category with its artifact count, plus `all`. Clicking narrows every column at once; several may be picked. The chips are rebuilt from each payload, so a project with different folder names gets different chips for free.
- [x] The category of a card is a pill on the card, and the drawer's category selector holds every category in the tree, with the artifact's own one chosen.
- [x] A `scratch` column: the bullet points of `todo/scratch.md`, one card each, a wrapped bullet joined into one point, capped. It is display-only — no buttons, not draggable, and not a drop target — and the board never writes that file. `plans.mjs` treats the file as the project's and does not read it, so this parse lives in the board and is the only place it parses a file.
- [x] `deferred` and `scratch` are rails: closed by default at every screen width, each showing only its title and its count, opened into a full column by its heading. Wide, a closed rail is a narrow strip with the title written sideways; stacked, it is a one-line bar across the screen with the title written normally. `done` keeps its fold-to-one-card behaviour instead.
- [x] A test file section for the page itself: the delivered script is run against a stub DOM, so the chip list, the column order, the rail states, the scratch card and the refused drop are all asserted, not only the HTTP layer.

### Column rules and access, corrected after use

Added after the board was used on a real tree: picking the `analysis` chip expanded the `scratch` rail.

- [x] Column openness comes from three sources in order: the person's own click, then a filter that matched something inside that column, then the column's default. A filter never undoes a hand click.
- [x] Visibility and selection are separate questions. A category chip is only about work that has a category, so an artifact without one — everything in `todo/deferred/`, every scratch point — is neither filtered out nor counted, and a chip never opens a column it cannot match. Only a search reaches the scratch pile.
- [x] A heading carries a control only where clicking changes the screen: `todo` is never folded, and one card cannot be hidden. A hand-opened column keeps its control whatever the filter does, so the click stays undoable.
- [x] Real `<button>` headings with `aria-expanded` and `aria-controls`, a `+`/`−` caret, the heading text saying what the click does, `matched/total` counts while a filter hides anything, `no match` in a column the filter emptied, `:focus-visible` on the toggle, and `Esc` closing the drawer.
- [x] The token gates writes, not reads, which is what `--help` and `board.md` promise: the URL without `#token` is a working read-only board that says so.
- [x] The drawer's **File** preview starts at the prose; a leading frontmatter block is dropped, because **Fields** already shows those keys.
- [x] An end-to-end pass over the running page in headless Chrome, one scenario per state the page can be in, each asserted before its screenshot is taken.

### Reading order and the card, changed after use

Added after reading the finished board as a person would: the eye starts at the left edge, and the left edge held `todo`, while a card repeated four near-identical buttons.

- [x] Screen order is the order the work is dealt with: `scratch`, `todo`, `doing`, `done`, `deferred`. The pile of un-planned points leads because it is where new work is noticed; `deferred` is last, at the edge a wide board cuts off first. `MOVES` and the drop rules do not change — only the draw order and which columns are rails.
- [x] The newest scratch point is on top. The file is append-only, newest last, so the board reverses before it caps: the cap then falls on the old end instead of hiding what was written today.
- [x] A card carries one control — the title, a real `<button>`, which opens the drawer — plus a `move` row whose buttons are labelled with the bare destination (`doing`, `done`) and bordered in that column's colour. Clicking anywhere on the card opens the drawer; `draggable` cards ask for the pointer with `cursor`, and the dragged card is dimmed.
- [x] `/` focuses the filter from anywhere except a field you are typing in. `Esc` steps back one level at a time — drawer first, then the filter and the picked chips — and does not require the focus to be in the filter box, because clicking a card moves it.
- [x] Rails read as folded: dashed border, darker panel, narrower strip, so an open rail and a normal column cannot be mistaken for each other.
- [x] Unit tests for the new interactions: card controls, whole-card click, scratch order, rendered order, `/` and stepped `Esc`.
- [x] The end-to-end rig rebuilt and run against a freshly built fixture: column order and rail geometry, rail open and close, card click, a `Plan` tick written back to the file, Escape stepping, `/`, chips and counts, a search that opens the scratch rail, a scratch note that writes nothing, drag start / over / drop / dragend, a drop refused on `scratch`, `validate`, and a read-only URL refused with nothing moved on disk.
- [x] All seven documentation screenshots re-shot from that fixture and `board.md` rewritten for the new order, the card, and the keys.

### Tests and documentation that move with the script

- [x] `engineering-standards/task-plans/board.test.mjs`: black-box, same style as `plans.test.mjs`. Covers `list --json`, `show` (content and `sha`), `move` (renames, keeps the name, reports the stale path it creates), `edit` (rewrites only the named fields, keeps quoting valid, refuses a newline), `step` (ignores a fenced checkbox, refuses an out-of-range index), and the board HTTP layer (token required, bad path rejected, `sha` mismatch returns 409, `POST /api/move` leaves the file in the new folder).
- [x] `engineering-standards/task-plans/plans.test.mjs`: `--help` still 25 lines or fewer, and the new commands leave the existing `check` and `new` expectations intact.
- [x] `plans.mjs` `--help`: one line per new command inside the 25-line ceiling — trim the `check` paragraph rather than raise the limit.
- [x] `skills/task-plans/SKILL.md`: the board appears in `## The script` as an optional human view, and the `list` line mentions `--json`. Procedures do not change; the file stays about as long as it is now.
- [x] `engineering-standards/task-plans/README.md`: names `board.test.mjs` and says why the tests are not in `skills/`.
- [x] `engineering-standards/task-plans/board.md`, added during verification: the board explained for a person, with screenshots of a running board. `SKILL.md` stays the agent-facing contract, so prose a human reads and the images that go with it live beside the tests, outside `skills/`.
- [x] `.github/workflows/standards.yml`: the task-plans test step runs the whole folder (`node --test engineering-standards/task-plans/`) so both test files run.
- [x] `engineering-standards/README.md`: the `task-plans` row says the skill also serves a local board.
- [x] Deliberate omissions: `adoption/templates/AGENTS-template.md`, `AGENTS-init.md` and `adoption/prompts.md` are not changed — the board is an optional view, not a quality gate, and those templates list quality gates. No `status` field is added to the template: `check` fails an artifact that writes a status inside the file, so the board derives it from the folder.

### Quality gates in this repository

- [x] `node --test engineering-standards/task-plans/`
- [x] `node skills/task-plans/scripts/plans.mjs check`
- [x] `npx markdownlint-cli2 "<the Markdown files changed>"`
- [x] `actionlint`
- [x] Manual: start the board here and in `privaticai`; move an artifact, tick a `Plan` item, edit a `summary`; confirm `plans.mjs check` agrees with the board afterwards, and that the token and `sha` guards reject a request without them.
- [x] Confirm `skills/task-plans/` still holds only files meant to ship, and that `check` reports no new problem.

### Downstream

- [ ] The commit body names the downstream effect: `skills/task-plans/` changed, so `skills-drift.yml` fails in every consumer (`privaticai`, `web3web4/uxica`) until each runs `npx skills update task-plans`.
- [ ] After the change is on `main`: in `privaticai`, run `npx skills update task-plans`, run its quality gates, and add the board command to `AGENTS.md` → `Dev Scripts`. Not earlier: the drift check compares the vendored copy against upstream `main`, so an early update fails that CI.

## Rationale

**Where the board lives.** Three options were weighed: a page inside the `privaticai` web host, a second app in that repo, or a script that ships with the skill. The skill is the only one that serves every repository, which is the requirement. It also keeps the assistive app clean: `apps/web` in `privaticai` is a camera + Ollama + SSE surface on 127.0.0.1, and a repo work tracker does not belong in its bundle or its build. The cost is a hand-written HTML page instead of React, which is exactly what keeps the board dependency-free.

**The script stays the only writer.** The board spawns `plans.mjs` instead of writing Markdown itself. Two consequences: `move` reports the stale paths a move creates (the behaviour `check` already has), and a future second host gets the same rules for free. The board owns transport, path validation and rendering, nothing else.

**Full editing is allowed, in bounded shapes.** Ticking a `Plan` box rewrites one line matching `^\s*- \[[ x]\]` plus a space, outside a fenced block; a frontmatter edit rewrites one named scalar line. Both are exact, so neither can eat prose. Free-form editing of the body is out on purpose: a browser textarea writing a whole artifact back would clobber the agent sessions working in the same file, and an editor is a better tool for prose.

**Why the token and the `sha` guard.** A server on a localhost port is reachable from any page the person has open, so a write endpoint without a token is a CSRF hole against their own browser; the token in the URL closes it. The `sha` guard is the cheap form of optimistic concurrency: the folders are shared with agents and editors, and last-writer-wins with no signal is how work gets lost.

**Why `move` does not roll back.** A move that leaves stale references is the normal state of a partly-finished task, and `check` exists to report exactly that. Moving the file back behind the user's back would hide a real problem. The board shows the `check` output and the person fixes the paths, which is what Procedure 2 step 3 already asks for.

**Ceilings that constrain the design.** `--help` must stay at 25 lines or fewer (org rule — agents pay for those lines), so each new command gets one line and the `check` paragraph loses weight. Tests must stay outside `skills/` because consumers receive the whole folder, so `board.mjs` has no test inside the skill.

**Assumptions to verify.** That a child-process spawn per UI action stays fast in a repository with a large `done/` (it is a directory walk plus one read per artifact). That `rename` between sibling status folders is all a move needs — it is, they are on one filesystem. That Node 18 has everything used here (`node:http`, `node:child_process`, `node:crypto`); no newer API is used.

---

## Outcome

`plans.mjs` gained the machine interface: `list --json`, `show`, `move`, `edit` and `step`, each printing the existing `OK` / problem line shape and keeping the meaning of exit codes 0 / 1 / 2. `skills/task-plans/scripts/board.mjs` ships beside it: a zero-dependency local board that binds `127.0.0.1`, requires the URL token on every write, validates the artifact path shape, and spawns `plans.mjs` for every read and write — the board never touches `task-plans/` itself.

`engineering-standards/task-plans/board.test.mjs` drives a real board over HTTP against a temporary tree: the token and `Host` guards, path validation, the `sha` conflict, each write endpoint, `plans.mjs check` agreeing afterwards, and the self-contained page. `plans.test.mjs` covers the rules engine of the new commands. `standards.yml` runs both files. `SKILL.md`, both READMEs and `AGENTS.md` name the board as an optional human view.

Verified against real trees, not only fixtures: the board served this repository and `privaticai` (43 artifacts), and moved, ticked, edited and checked artifacts through the real `plans.mjs`. A headless Chrome drove the page itself: a card button, a drawer checkbox, a field save, a drawer move, a drag and drop, and a stale `sha` all changed the files as expected with no script error. A phone viewport stacks the columns, makes the drawer full width and leaves no horizontal overflow.

Verification found these real defects, all fixed and covered by a test:

- A move that left stale paths returns 422 while the file has really moved, and the page treated any non-2xx as "nothing happened", so the card stayed in its old column.
- A `\n` written inside the page template literal reached the browser as a raw newline inside a string, so the whole inline script failed to parse and the board rendered empty. The inline-script test now parses what the server sends instead of re-reading the source.
- `board.mjs` turned its own `file:` URL into a path with `.pathname`, which keeps `%20`: the board crashed in any folder whose path holds a space, and would on Windows. It uses `fileURLToPath`.
- Every failure, including a crash inside the board, answered 400, and a JSON body that was `null` or an array crashed a handler. Client mistakes are 400, a failure in the board is 500.
- A card moved to `done/` without an `Outcome` returned 200, and the failure only appeared in CI. A move now runs `plans.mjs check` on the moved file, so a broken rule of the new folder shows as the same "moved, but the check failed" report.
- The `check` report printed into `#log`, which sits inside the drawer: the drawer is `visibility:hidden` until a card is open, so **validate** answered with a toast and no report at all unless a drawer happened to be open. The report is now a `<details id="logbox">` of its own under the board, and the validate handler opens it.
- Below 52rem the board stacks into a column, but `.col` kept `flex:1 1 16rem`, which sets a minimum *height* once the flex direction is vertical: every column reserved 16rem, so a phone showed a tall empty box under short columns. The rule is `flex:0 0 auto;width:100%` there.
- `parsePath` returned a `key` no caller read.

The board is now documented for a person in [`engineering-standards/task-plans/board.md`](../../engineering-standards/task-plans/board.md), with screenshots of a running board in `engineering-standards/task-plans/img/`. The tests and the images stay outside `skills/` for the same reason: consumers receive the whole skill folder, and `SKILL.md` is the agent-facing contract. The page and its two layout rules above were found by photographing real states, which is the only way they surface without a browser open.

**Second round: the whole tree, and the work that is not tracked yet.** The first page drew only the categories a fixture happened to use, and showed nothing from `todo/scratch.md`. On the real `privaticai` tree that hid two of three categories and eight findings. `GET /api/board` now returns `categories` (the sorted status subfolder names, `deferred` excluded) and `scratch` (the bullets of `todo/scratch.md`, each continuation line joined into its point, capped). The page draws a chip per category with its count and `all`, marks each card with its category, and offers every category in the drawer's selector — nothing in the page or the script names a category, so a project with its own folder names needs no change. `scratch` is a column of notes with no buttons, not draggable and not a drop target; it is the only file the board reads without `plans.mjs`, because that file belongs to the project and the rules engine deliberately never parses it. `deferred` and `scratch` are rails: at 52.01rem and wider each is a 2.6rem strip with a `vertical-rl` title and its count, opened by its heading; stacked, a rail is open, since a sideways heading above its own full-width row is worse than its cards. `done` still folds to one card rather than becoming a rail.

Two layout defects came out of that change and are fixed with tests: a rail was collapsed by a class alone, so a stacked phone showed two closed strips and hid their content (the class is now `rail open` unless the media query matches, with a `change` listener that re-renders on resize), and `flex-direction:row-reverse` on a collapsed heading read the title bottom-to-top. The page tests now drive the script the browser actually receives — `GET /` is parsed for the inline `<script>` and run against a stub DOM — so the chips, the column order, the rail states, the scratch card and the refused drop are asserted rather than only the HTTP layer behind them. `engineering-standards/task-plans/board.md` was rewritten around those columns and every screenshot re-shot from a demo tree that holds three categories, two deferred artifacts and five scratch points, one of them wrapped over two lines.

**Third round: the two rails stay closed everywhere, and the two scripts say what each is for.** `deferred` and `scratch` were wide-screen rails that opened themselves when the columns stacked. The user asked for them closed by default at every width, because the board is for live work. The closed-state CSS moved out of the `@media (min-width:52.01rem)` block, so a rail is a strip unless its heading has been clicked or a filter needs it; `render()` decides `open` from `touched(status)` alone. That made the page's `wide()` helper and its `matchMedia(…).addEventListener("change", render)` dead, and both were deleted — nothing in the page now depends on viewport width. Stacked, a sideways title above its own full-width row is useless, so a closed rail there is a slim bar across the screen with its title written normally (`writing-mode:horizontal-tb`) and one tap opens it.

The rig that photographs the phone state caught a defect the CSS alone did not show: `min-height:13rem`, needed for the sideways title, made the stacked bar 232 px tall. The stacked override now resets `min-height:0`, and a page test asserts that reset so it cannot regress. `img/board-7-phone.png` was re-shot from a demo tree that matches the wide screenshots.

The split between the two scripts is now stated where each is read: the header of `plans.mjs` calls itself the interface for agents and the owner of the rules, the header of `board.mjs` calls itself the board for a person that runs `plans.mjs` for every action, and `SKILL.md`, `engineering-standards/README.md` and `engineering-standards/task-plans/README.md` say the same in one clause each. `plans.mjs` is a CLI, not a module, so the board spawns it with `spawnSync(process.execPath, [plans.mjs, …])` rather than importing it.

**Fourth round: what a filter is for.** Using the board on a real tree, picking the `analysis` chip expanded the `scratch` rail. `render()` derived openness from "a filter is active", so any chip or search word force-opened every column — including the scratch pile, whose points carry no category and can never match a chip. Openness and visibility are now separate questions in the page: one predicate decides which cards show (a card without a category is not something a category chip can speak about, so a chip never hides one), a second decides which column a filter opens (only a column holding something the filter positively asked for), and a heading the person clicked by hand keeps whatever state they left it in. A chip therefore leaves the deferred pile and the scratch points alone, counts included; only a search reaches the scratch pile. A heading carries a toggle only where clicking changes the screen — `todo` is never folded, and one visible card cannot be hidden — while a hand-opened column keeps its toggle whatever the filter does, so a click stays undoable. Headings are real `<button>`s with `aria-expanded` and `aria-controls`, a `+`/`−` caret, and `matched/total` counts only while the filter hides something; `Esc` closes the drawer; the drawer's **FILE** preview drops the leading frontmatter because **FIELDS** already lists those keys. The token now gates writes only, which is what `--help` and `board.md` promise — driving the read-only URL found the board refusing to render at all.

That round was checked by an end-to-end pass in headless Chrome over a demo tree: one scenario per state the page can be in (each category chip on its own, search, a hand toggle, a hand toggle under a filter, the rails, the drawer, the read-only URL, a phone viewport), each asserted before its screenshot is taken, and the fixture rebuilt before the shot that ships in the docs. Every scenario passes, and the seven images in `img/` came from that run; `board.md` now states the column rules as the page applies them.

**Fifth round: the reading order and the card.** Asked to reorder the columns "for the best" and to improve the design, the board was read again the way a person reads it. The eye starts at the left edge, and the left edge held `todo` while the pile of un-planned points — where new work is actually noticed — sat at the far right. Screen order is now `scratch`, `todo`, `doing`, `done`, `deferred`: notes, then the live work left to right, then what is parked, at the edge a wide board cuts off first. `MOVES`, the drop rules and the move vocabulary did not change; only the draw order and which columns are rails. Because the file is append-only, newest last, the scratch rail reverses before it caps, so the newest point is on top and the cap falls on the old end instead of hiding what was written today.

The card was the other half. It carried four near-identical buttons, so it read as a control panel rather than as a piece of work. It now carries one control — the title, a real `<button>`, which opens the drawer where every action lives — plus a `move` row: one dim word names the row, each button is labelled with the bare destination, and each button's border takes its destination column's colour. Clicking anywhere on a card opens the drawer, a dragged card is dimmed, and the rails read as folded (dashed border, darker panel, narrower strip) so an open rail and a normal column cannot be confused. Two keys were added for a long board: `/` focuses the filter from anywhere except a field you are typing in, and `Esc` steps back one level at a time — drawer first, then the filter and the picked chips. `Esc` deliberately does not check where the focus is: clicking a card moves it out of the filter box, and a focus-gated `Esc` could never undo a filter the person can still see on screen.

Verification for this round is a rebuilt headless-Chrome rig over a freshly generated demo tree, 34 assertions: rendered column order and rail geometry, a rail opening and closing, a card click reaching the drawer, a `Plan` tick written back to the file, Escape stepping, `/`, chips and counts, a search that opens the scratch rail, a scratch note that writes nothing, a full drag start / over / drop / dragend, a drop refused on `scratch`, `validate`, and the read-only URL refusing with nothing moved on disk. Three of these caught something real: two first failed as wrong test assumptions (the `todo` column holds two cards; picking a chip obviously keeps that chip's cards visible, so clearing it must be asserted by counting cards before and after), and one caught the `Esc` focus bug described above. The rig also cost two traps worth keeping — `Page.navigate` to a URL differing only in its hash is a no-op, so the page silently kept the filtered state of the previous phase until the rig navigated via `about:blank`, and `drawer.dataset.open` is `undefined` on a freshly loaded page, so it must be compared with `!== 'true'` and not `=== 'false'`. All seven screenshots in `img/` came from that run and [`board.md`](../../engineering-standards/task-plans/board.md) was rewritten for the new order, the card and the keys.

### Notes

- `node --test <directory>` does not work here (Node 22 with no package manifest — "Cannot find module"). CI and the READMEs use the glob `node --test engineering-standards/task-plans/*.test.mjs`, which runs both files as the Plan intended.
- `GET /api/board` returns `categories` instead of embedding a `check` summary. A repo-wide stale-path scan on every reload is work most draws do not need; `POST /api/check` (the validate button) and the check after a move cover the need. `edit` and `step` are not checked after they run; they cannot change which folder rules apply.
- Reads are gated by the loopback `Host` check alone; the token is required on the four write endpoints and on `POST /api/check`. The board serves no files and no other origin's page can read a response it cannot name, so a token on reads would only break the read-only URL the help text promises. The page-side toast on a refused write is worded slightly differently from the server's; both say "Read-only".
- A `sha` mismatch returns 409 with an explanation, not the current content. The board reloads the artifact instead, which reaches the same result without a second round trip.
- `edit` with no option is exit 2, not a no-op; clearing a field writes an empty `issue:` key, which `check` accepts and `list` ignores.
- A move onto an existing file name is refused on stderr with exit 1; the board maps that to 422 and leaves the file alone.
- `--help` stayed within the ceiling: 25 lines for `plans.mjs`, 9 for `board.mjs`.
- `adoption/templates/*` deliberately untouched, as planned: the board is a view, not a quality gate.
- The PNGs in `engineering-standards/task-plans/img/` are the first committed images in this repository. They are the board's own screenshots, captured at `deviceScaleFactor: 1` and quantized (roughly 27–62 KB each, under 350 KB in total), because a docs image has to stay small enough that cloning the repo for one script does not carry weight. Anything larger belongs elsewhere.
- The screenshots are taken by a throwaway Node script that drives a headless Chrome over CDP (`Runtime.evaluate` before the shot to put the page in the state being photographed, `Page.captureScreenshot`, and a height fitted to the content). Each state is asserted by that script's return value before the file is written; a screenshot of the wrong state otherwise looks correct.
- The two unchecked `Downstream` items are the commit body and the post-merge `npx skills update task-plans` in each consumer. They cannot finish before the merge, so they stay open here.
