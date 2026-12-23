# task-plans web board

`skills/task-plans/scripts/board.mjs` serves the task-plans kanban as a local web page: one column per status, one card per artifact, and the notes pile beside them. It is for people. An agent works through `plans.mjs` and needs no page; a person deciding what comes next wants to see the whole board, put it in order, and follow the agents as they work. Every action on the page calls the same code as `plans.mjs` (`scripts/lib/`), so the page cannot disagree with the command line.

![The board: notes and deferred as closed rails at the edges, todo in priority lanes with a blocked card and one that waits on another, doing at its work-in-progress limit, one card in review, done folded to its newest three](img/board-1-overview.png)

## Start it

```sh
node .agents/skills/task-plans/scripts/board.mjs [--port N] [--wip N] [--name NAME] [--repo PATH]... [--no-scan]
```

It prints the repositories it shows and one URL, and serves `http://127.0.0.1:<port>` only. Use that URL exactly: the token after `#` is what makes the page writable. Opened without it, the board is read-only: every control that writes is hidden, and the counts line says `read-only`.

- `--port N` picks the port. Without it the board takes 8765, or the next free port up to 8775 when another board already runs. `0` lets the system choose. A port you name that is busy is an error.
- `--wip N` sets a work-in-progress limit for `doing`. The column heading shows `2/3`, and turns red above the limit.
- `--name NAME` is who the board records as the mover and the author of new cards. The default is `git config user.name` of each repository, else `person`.
- `--repo PATH` and `--no-scan` choose the repositories; see [Many repositories](#many-repositories).

The page is static files from the skill's `scripts/board/` folder, including the two libraries that render an artifact. No file from the repository is served, nothing is fetched from a network, and a content security policy forbids inline script and style. Only `127.0.0.1`, `localhost` and `[::1]` are accepted as the `Host`, and every write must carry the token.

The page follows the files by itself: it polls a fingerprint of each tree every few seconds and redraws when an agent moves a card, ticks a step or adds a note. An open drawer follows its card to another column, and a note you are typing survives the redraw. The dot beside the title is green while the server answers and red when it has stopped.

## Many repositories

One board shows every repository you work in, so you start it once. It shows, in this order:

1. the repository it starts in,
2. then, by name: the folders beside it that have a `task-plans/` folder (`--no-scan` leaves them out), every `--repo PATH`, and every repository you asked it to remember.

Started outside any repository, it shows the folders inside the one it starts in that have a `task-plans/` folder. Hidden folders are skipped.

```sh
node .agents/skills/task-plans/scripts/board.mjs --add ~/work/other-repo     # remember it, then exit
node .agents/skills/task-plans/scripts/board.mjs --remove ~/work/other-repo  # forget it, then exit
```

The remembered list is `~/.config/task-plans/repos` (or under `$XDG_CONFIG_HOME`), one path per line; you can edit it by hand. A remembered path that is gone is reported when the board starts and skipped.

The select box beside the title picks the repository; `g` focuses it. Each line shows what is open there: `privaticai · 2 doing · 1 review · 1 blocked`. The URL carries the choice as `?repo=<name>`, so you can bookmark one URL per repository, and the browser's back button returns to the one before. Without `?repo=`, the page opens the repository the board started in. Two folders with the same name get a suffix: `app`, `app-2`. The page names a repository by that name only; the server never takes a folder path from a request.

**all repositories**, the first line of the select box, shows `doing` and `review` of every repository on one page, one lane per repository. It is the view to follow agents that work in several repositories at once. The filter box, the priority chips and **blocked or waiting** work there too. It only reads: click a card and it opens in its own repository, where you can change it.

**A repository with another version of the skill is read-only.** The board writes with its own rules, so it writes only where the repository's copy of `scripts/lib/` is the same as its own. Elsewhere the select box marks the repository `read-only`, the counts line says why, and every write is refused. Run `npx skills update` in that repository, or start the board from it. The board checks on every request, so an update takes effect without a restart.

## The columns

The board reads left to right in the order work flows: `notes`, `todo`, `doing`, `review`, `done`, `deferred`.

- **notes** — the bullets of `todo/notes.md`, grouped by the file's `##` headings and shown in file order. Not tracked work.
- **todo** — the queue, in the order a person set: priority lanes first (`critical` to `low`, then no priority), then the order they dragged, then oldest first.
- **doing** — work in progress. A card shows who holds it (`@owner`).
- **review** — work its author has finished and checked. A person or another agent accepts it into `done`, or returns it to `doing`.
- **done** — accepted work, newest finished first, folded to its newest three. `show N more` unfolds it.
- **deferred** — parked for a later phase.

`notes` and `deferred` are rails: closed by default, a narrow strip with the title on its side. Click the heading to open one. A search that matches something inside a rail opens it; your own click always wins over the filter.

A card shows its priority, a red `blocked` flag (hover for the reason), a yellow `waits on N` flag while a card it depends on is not done, how long it has been in this column, its category and slug, its owner and reviewer, `issue` and `pr`, and a bar of its `Plan` items. Under that, one or two buttons offer the next step: `todo` offers `doing`, `doing` offers `review`, `review` offers `done` and `doing`.

## Drag to move and to order

Drag a card to another column to move it, or within its column to reorder it. A blue line shows where it will land. Dropping a card next to another one gives it that card's priority: dragging a card into the `critical` lane makes it `critical`. `done` keeps its own order, by when the work finished.

A move into `review` or `done` is refused while the artifact's `## Outcome` is empty. Nothing moves, and the reason appears at the bottom of the page. A move that leaves other Markdown files naming the old folder does happen; the page lists those files so you can fix them.

## The drawer

Click a card to open it from the right.

![The drawer on a card that waits on another: move buttons with a category selector, order buttons, the board fields with the dependency linked, the frontmatter fields, and the Plan](img/board-2-drawer.png)

- **Move to** — every column the card may go to, with a category selector for leaving `deferred` or changing category.
- **Order** — `top`, `up`, `down`, `bottom`: the same as dragging, by keyboard.
- **Board** — priority, owner, reviewer, blocked reason and dependencies (slugs, comma separated; a dependency already in `done` is shown by its file name). These are written to the card's file in `task-plans/card-data/`; the artifact does not change. **save board fields** sends only the fields you changed, so it never undoes what an agent set meanwhile.
- **Fields** — `summary`, `issue` and `pr` in the artifact's frontmatter.
- **Plan** — the `- [ ]` items under `## Plan` as checkboxes, and a box to add an item.
- **History** — when the card was created, and every move with who made it.
- **File** — the rendered artifact. Markdown becomes HTML: headings, lists, task ticks, tables with their column alignment, quotes and fenced code. HTML inside an artifact is cleaned first, so a script, a form or an event handler shows as text; a link to a web address (`http://` or `https://`) opens in a new tab with no access to the board, and every other link, whether written in Markdown or as an HTML tag, is not followed: a Markdown link to a file is shown as its path, since the board serves no repository file. A table that is wider than the drawer scrolls inside its own box. `edit file` turns it into a text editor over the whole file; `save file` refuses text that breaks the template (no frontmatter, a status written in the file, an empty Outcome in `review` or `done`).

The drawer keeps the hash of the file it was drawn from and sends it with every write. If the file changed on disk meanwhile — an agent edited it, or another tab did — the write is refused, nothing is written, and the drawer reloads. While you edit, a warning appears as soon as the file changes underneath you.

## Notes and new cards

Open the `notes` rail to add a note at the end of `notes.md`, drop one, or promote one into a card.

![Promoting a note: the dialog takes the note's first sentence as the summary, its [high] tag as the priority, and the whole note as the Context](img/board-3-notes.png)

**promote** opens the new-card dialog filled from the note: its first sentence as the summary, a `[critical]`, `[high]`, `[medium]` or `[low]` tag in it as the priority, and the whole note as the Context. **create** writes a `todo` card and removes the note. **+ new card** (or `n`) opens the same dialog empty, and can start the card in `todo` or `doing`. The slug comes from the summary unless you type one.

## Stats

**stats** shows the flow of the board: cards per column, open cards per priority, cards finished in the last 7 and 30 days, the median cycle time (first move to `doing` until `done`) and lead time (created until `done`), the blocked cards, the cards waiting on another, and the cards longest in `doing` and `review`. Each card in a list opens its drawer.

![The stats dialog: counts per column and per priority, finished cards, median cycle and lead time, then the blocked, waiting and oldest cards](img/board-4-stats.png)

The numbers come from the moves `plans.mjs` and the board record. A card moved with plain `mv` has no record of when, so it is counted in its column but left out of the time-based numbers; the dialog says how many.

## Filtering and keys

The chips in the header filter every column at once: a category (from the folder names in this tree), a priority, and **blocked or waiting**. The filter box matches the slug, summary, category, path, owner and blocked reason. **clear filters** resets them. **validate** runs `check` over the whole tree and shows the report under the board.

`/` jumps to the filter box, `n` opens a new card, and `Esc` steps back one level: the open dialog, then the drawer, then the filters. Every control is a real button reachable with `Tab`; dragging is a shortcut for the move and order buttons.

## On a phone

Below 52rem the columns stack full width, the header scrolls away with the page, and the drawer takes the whole screen. A closed rail is a one-line bar.

![The board at 390 px wide: the header, the notes rail as a one-line bar, and todo in priority lanes](img/board-5-phone.png)

## What the board does not do

It does not delete or rename artifacts, never uses git, and never moves a card from one repository to another. It opens no card for you and picks no work: the order is yours, and an agent takes the top card only when you tell it to (`plans.mjs next`). Nothing on the board is required: every action is also a command, and [autonomous.md](autonomous.md) shows how to let agents work with no person at the board. `plans.mjs --help` lists the commands behind the buttons.
