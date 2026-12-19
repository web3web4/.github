# task-plans web board

`skills/task-plans/scripts/board.mjs` serves the `task-plans/` folders as a board: one column per status, one card per artifact. It is for people. An agent reads the folders through `plans.mjs` and needs no page; a person deciding what to work on next wants to see the whole tree at once, open an artifact, tick a `Plan` item and move a card without remembering the commands. Every action still runs `plans.mjs`, so the page cannot disagree with the rules.

![The board on first load: scratch as a narrow strip on the left, then todo, doing, one folded done card, and deferred as a narrow strip on the right](img/board-1-first-load.png)

## Start it

```sh
node .agents/skills/task-plans/scripts/board.mjs
```

It prints one URL and serves `http://127.0.0.1:<port>` only. Use that URL exactly: the token after `#` is what makes the page writable. Opened without it, the board is a working read-only view — it says so beside the counts, and every button answers "Read-only". Pass `--port N` when the port it chose is taken. Close it with Ctrl-C.

The page is one self-contained HTML document, generated in memory. No file from the repository is served, and nothing is fetched from a network. Only `127.0.0.1`, `localhost` and `[::1]` are accepted as the `Host`, and every write must carry the token.

## The columns

The board is read left to right in the order you deal with things: the pile of un-planned points first, then the live work (`todo`, `doing`, `done`), then the deferred work. `deferred` is last, at the right edge, where a wide board cuts it off before it hides anything that is moving.

Two columns start narrow on purpose — `scratch` and `deferred` are closed at every screen width, because the board is for live work and those two are read on demand — and `done` starts folded to its newest card, so finished work stays visible without taking the space of a full column. `todo` and `doing` are always wide.

A closed column carries a `+` in its heading, an open one a `−`, and the heading says what the click does. Closed, a rail keeps only its heading: a narrow dashed strip with the title written sideways and the number of items in it. A heading offers no control where clicking would change nothing — `todo` is never folded, and one card cannot be hidden.

What is open is yours first: your own click wins, and a filter never undoes it. With no click of yours, a filter opens a column only when it matched something inside it, so a category chip never unfolds the `scratch` rail, which holds nothing that has a category. Clearing the filter folds the columns back to their default.

While a filter hides anything, a heading shows `matched/total`, for instance `1/4`, and a column with no match says `no match` instead of listing cards.

A status folder that holds nothing is still drawn, with `none` in it, so an empty column reads as empty rather than as missing.

The first strip is the pile: the bullet points of `todo/scratch.md`, the findings that are not tracked work yet. The newest point is on top, so the cap falls on the old end. A point is shown as a note with no buttons — the board never writes that file, and a card cannot be dropped on it. A bullet wrapped over several lines is one note.

A card shows the artifact's `summary` (or its slug when it has none), then the slug, its category, the date from its filename, `done/total` `Plan` items, and `issue` and `pr` when set. Click anywhere on it to open the drawer. Under the title, one dim word — `move` — names the row of destination buttons, and each button is labelled with the column it moves the card to: `todo` offers `doing`, `deferred` and `done`; `done` offers `doing` and `todo`. The border of a button takes the colour of its destination, so a row reads without being read. Drag a card to another column for the same result.

![scratch and deferred opened into columns: the deferred cards still offer only 'todo', the scratch notes carry no buttons](img/board-2-rails-open.png)

## Filtering

The chips beside **reload** are the categories of this repository — the folder names under `todo/`, `doing/` and `done/`, each with the number of artifacts in it. They are read from the tree, so a project with `accessibility` instead of `fixes` gets an `accessibility` chip with no change to the page. Click one to keep only that category, another to add it, and `all` to clear the choice. `todo/deferred/` is a status, not a category, so it never becomes a chip.

The filter box matches the slug, summary, category or path, and both filters act on every column at once. The pile is filtered by its own text, and a search that matches a point there is what opens the `scratch` rail. A chip is only about work that has a category, so picking one leaves the `deferred` pile where it is. **reload** re-reads the folders, which is how an artifact moved by an agent appears.

![Two categories picked: analysis and fixes. Each heading counts what it shows, `2/4` or `1/3`, and the two closed rails stay closed because a category is not about them](img/board-3-category-filter.png)

## The drawer

Clicking a card slides the artifact in from the right in four sections. **close** shuts it, and so does `Esc`.

- **Plan** — the `- [ ]` items under `## Plan`, as checkboxes. Ticking one runs `plans.mjs step`.
- **Fields** — `summary`, `issue` and `pr`. **save fields** runs `plans.mjs edit`.
- **Move** — the same destinations as the card, plus a category selector holding every category in the tree. The selector is there for a `deferred` card too; it names the category the card returns to, and the server drops the category when the destination is `deferred`, because `todo/deferred/` has no category folders.
- **File** — the path and the rendered Markdown, from the first heading down: the frontmatter is already in **Fields**, so it is not shown twice. `http(s)` links open in a new tab; a relative link is shown as text, because following it would leave the board and drop the token.

The drawer holds the hash of the file it was drawn from and sends it with every write. If the file changed on disk meanwhile — an agent edited it, or a second browser tab moved it — the write is refused with `409`, nothing is written, and the board reloads the card and the drawer.

![The drawer open on an artifact: Plan, Fields, the Move row with its category selector, and the rendered file](img/board-4-drawer.png)

## validate

**validate** runs `plans.mjs check` over the whole tree. The report appears in the collapsible panel under the board, which opens itself, and in a toast. It never changes a file.

![validate with the check panel open and its report below the columns](img/board-5-validate.png)

## When a move breaks the rules

Moving to `done/` is checked in the destination folder, so an artifact with no `## Outcome` is reported the moment it lands there. The move is not undone — the file really moved, and `plans.mjs move` succeeded — but the toast turns red and carries the `check` report:

![A move to done that passed, with the check failure that followed in a red toast](img/board-6-check-failed.png)

Fix the artifact and move on; CI runs the same check. A move that leaves paths naming the artifact's old folder is reported the same way, with the list of files to correct.

## Keyboard

Nothing on the board needs a hover or a drag, and every control is a real button reachable with `Tab`. Two keys help when you are working down a long board: `/` jumps to the filter box from anywhere, unless you are already typing somewhere, and `Esc` steps back out one level at a time — it closes the drawer first, and with no drawer open it clears the filter and the picked chips. `Esc` does not care where the focus is: clicking a card moves the focus, and the board is still showing what you asked to hide.

## On a phone

Below 52rem the columns stack full width instead of scrolling sideways, and the drawer takes the whole screen. A closed column stays closed there, as a one-line bar across the screen with its title written normally — a sideways title is useful beside several columns, not above one. Opening it is one tap on that bar.

![The board at 390 px wide: columns stacked, the two closed ones one-line bars](img/board-7-phone.png)

## What the board does not do

It does not create, delete or rename artifacts, and it does not edit the body of a file — those stay on the command line, where an agent does them. It never writes `todo/scratch.md`, and it never turns a point of that pile into an artifact: the user decides what becomes tracked work. It opens no artifact for you and picks no work: the list is state, not a source of work. `plans.mjs --help` lists the commands behind the buttons.
