# Maintaining the task-plans skill

For whoever changes the skill or its scripts. Nothing in this folder ships with the skill, so no agent that uses the skill loads it. It is read only when the skill itself changes. User-facing documentation is in [README.md](README.md), [board.md](board.md) and [agents.md](agents.md).

## Principles every change must keep

Judge each change against these before the checklist in [Changing it](#changing-it). A change that breaks one needs a reason written in the commit message.

1. **Minimum context.** An agent pays for every line, when it checks whether the skill applies and again while it works on a task.
   - Say each thing once, in the one place that needs it ([next section](#what-an-agent-loads-and-when)).
   - Never give an instruction that an agent would follow in both cases. One case, one file.
   - Rationale, history and person-facing text stay out of anything shipped.
   - Measure: read `description` and `SKILL.md` as a new agent. Delete any line that would not change what it does.
2. **Smooth with or without a person.** The same commands serve an agent working alone and an agent working with someone watching.
   - No step may need a person or the page. The board is a view and a steering wheel, never a requirement.
   - Every state an agent can reach has a way out it can run itself, or the docs name the one command a person runs to free it ([agents.md](agents.md)).
   - Failures are explicit and carry an exit code, so an agent never has to guess whether a command worked.
   - Measure: run the worker and reviewer loops from [autonomous.md](../../skills/task-plans/autonomous.md) on a scratch tree with no browser open.
3. **Intuitive for agents and people.** A name, flag or message should be guessable by someone who has not read the docs.
   - A person and an agent do the same thing with the same word. The page's buttons call the same operations as the commands.
   - A wrong command or argument count prints the valid ones, never only "error".
   - A plain `mv` between folders stays a valid move.
   - Measure: try a wrong command and a missing argument. Check that the message tells you what to type next.
4. **Documentation that matches the code.** Every command, field and column is described once in the right place, and the tests keep the shipped text honest.

## What an agent loads, and when

The skill is paid for by every agent in every session that touches a task, so each line must earn its place.

| Loaded | When | Budget | Holds |
| --- | --- | --- | --- |
| `description` in `SKILL.md` | Every session, to decide whether the skill applies | 400 characters | When to use the skill |
| `SKILL.md` | An agent starts, resumes, moves or finishes a task | 110 lines | What every task needs: the model, the commands, Procedures 0 to 5 |
| `autonomous.md` | Only when the user says to work or review the board on one's own | a page | The worker and reviewer loops and their limits |
| `plans.mjs --help` | When an agent needs a flag | 25 lines | Every command and flag; also the source of the usage line in argument errors |
| Nothing | Never | none | Rationale, person-facing docs, tests, screenshots: this folder |

Where a new sentence goes:

- Every task needs it: `SKILL.md`, in the one procedure it belongs to. Do not say a thing twice; point to the procedure.
- One case needs it (unattended work, a rare recovery): its own file beside `SKILL.md`, linked from the one case in Procedure 0 that needs it.
- It explains why, or is for a person: this folder.
- It is a flag or an argument: `--help`, generated from the same table the code uses.

The tests enforce the budgets and that `SKILL.md` names every heading of the template `plans.mjs new` writes.

## Where the code is

Every rule is in `scripts/lib/`. `plans.mjs` parses arguments, prints and sets the exit code. `board.mjs` answers HTTP. Both call `lib/ops.mjs`, so the page and the command line cannot disagree.

| Module | Owns |
| --- | --- |
| `errors.mjs` | The three failures and their codes: `UsageError` (2), `Refused` (1), `Conflict` (3) |
| `tree.mjs` | The `task-plans/` root, the folders, finding an artifact from a `CARD` |
| `markdown.mjs` | Frontmatter, sections, Plan steps, the template, what one file must meet |
| `state.mjs` | `board.json`: read, validate, write, column order, ranks |
| `notes.mjs` | `todo/notes.md` |
| `check.mjs` | `check`: the rules over the whole tree |
| `stats.mjs` | Flow numbers and the move feed |
| `lock.mjs` | The write lock |
| `ops.mjs` | Every command as a function, each mutating one wrapped in the lock |

The board's page is `scripts/board/`: `view.mjs` is pure and unit-tested in Node, `markdown.mjs` renders an
artifact (markdown-it, then DOMPurify when a window is there to clean raw HTML with), `app.mjs` is the DOM.

## Decisions that hold the design up

- **The folder is the status, one file is one card.** A plain `mv` is a valid move and nothing needs migrating. A status written inside the file is a `check` failure.
- **Management state is a separate file.** An agent doing a task needs `Context` and `Plan`, not rank or move history, so those cost it nothing unless it asks. `board.json` is keyed by file name, which survives every move, and consumers list it in `.prettierignore` so no formatter rewrites it.
- **No dependency.** The scripts run with plain `node` in every consumer, and `npm install` never runs. A dependency would mean vendoring a bundle into every consumer, and into their drift check.
- **The page's two libraries are the one exception, and they stay bundles.** `markdown-it.mjs` and `purify.mjs` are the upstream browser builds, dependency-free and checked in beside their `.LICENSE.txt`; `markdown.mjs` is the only file that imports them. The board serves them as its own static files, so nothing is fetched from a network and the content security policy still allows only `'self'`. Replacing one is: take markdown-it's `dist/browser/markdown-it.esm.min.mjs` or DOMPurify's `dist/purify.es.mjs` from the npm package, delete the trailing source-map comment, keep the license header and the `.LICENSE.txt` in step, and add the file to `FILES` in `board.mjs`; the result must equal the npm file apart from that one comment line. DOMPurify is the page's security boundary for HTML written inside an artifact: update it on every release that fixes a bypass, and re-run the hostile-input check in the browser after any change to `markdown.mjs` (script, event handler, `javascript:` and `data:` link, SVG, MathML, form, `style`, `id`). Never add an npm package to `skills/`, and never point the page at a CDN.
- **Refuse, never half-move.** `move` into `review/` or `done/` without an `## Outcome` changes nothing.
- **One lock for every write.** `task-plans/.board.lock` (git-ignored) is created with `O_EXCL`, holds the writer's process id, is re-entered inside one process, and is taken over when its process is gone or it is older than 30 seconds. `next --claim` picks and takes a card inside it, so two agents never get the same card.
- **A held card is never taken away.** Nothing reassigns a card from a slow or stopped agent, because a wrong takeover costs more than waiting. A person frees it ([agents.md](agents.md)).
- **The board is optional and read through the same code.** Writes need a loopback `Host` and the token from the URL; the page is static files from `scripts/board/` under a strict content security policy that allows script, style and images only from itself.
- **One board, many repositories, one set of rules.** Every function in `lib/` takes the `task-plans/` root, so one process serves many trees. It writes only to a repository whose vendored `scripts/lib/` hashes the same as its own, because a different copy may have different rules for the same files. The page names a repository by id; the server maps the id to a root it found at start, never to a path from the request.

## Changing it

The skill, its scripts, their `--help`, the docs and the tests describe one contract: the commands, the artifact shape, the columns, the `board.json` fields, what `check` reports. Change one, check the rest:

0. **Principles**: read the four above and say which your change touches.
1. **Rule in `lib/`**, then the command or route that exposes it, then `--help` (25 lines or fewer), then `SKILL.md` only if an agent must act differently.
2. **Tests** in `plans.test.mjs` (the command line, black box) or `board.test.mjs` (HTTP, and `view.mjs` and `markdown.mjs` imported with no window). Add a case for what the change introduces. Investigate the code before assuming a failing test is wrong.
3. **Docs** in this folder: [board.md](board.md) for what the page does, [agents.md](agents.md) for unattended work. Live docs describe the current state only: no history, no counts.
4. **Screenshots** in [img/](img/) when the page changed visibly: serve a scratch tree of fixture cards, not a real repository's, and retake all five so they agree.
5. **Adoption templates**, when the process an agent follows changed: `engineering-standards/adoption/templates/AGENTS-template.md` and `AGENTS-init.md`.

Constraints that bite:

- **ESLint-clean under a consumer's rules.** Consumers lint `.agents/skills/` (`eqeqeq`, `prefer-const`, `no-unused-vars`, `no-empty`, `no-unused-expressions`, `no-unsafe-finally`). Run a consumer's ESLint on a copy of `scripts/` before finishing, with the two vendored bundles removed from the copy: minified code cannot meet a hand-written config, which is why every consumer that lints or formats anything ignores `.agents/skills/`.
- **Node 18.** No newer API than the oldest supported release has.
- **A new `check` rule fails old cards in every consumer.** Their full `check` runs in CI. Say so in the commit message, and run `plans.mjs check` in each consumer before you ship.
- **A change to `board.json` fields or their meaning** needs a reader for the old file, or a statement to consumers.
- **Every edit to `skills/task-plans/` is drift in every consumer** until they run `npx skills update`. `skills-drift.yml` fails their CI on any local difference, so consumers never edit the skill in place.
- **The browser quirks that cost time**: a `data-*` flag on a container must not collide with a `closest()` selector; a `display` rule beats the `hidden` attribute; the same-URL hash navigation and cached assets need a navigation to `about:blank` first.

## Checks

```sh
node --test engineering-standards/task-plans/*.test.mjs
node skills/task-plans/scripts/plans.mjs check
npx markdownlint-cli2 "<the Markdown you changed>"
```

The `task-plans-tests` job in [`standards.yml`](../../.github/workflows/standards.yml) runs the first two on every push and pull request. For the page, drive it in a browser against a scratch tree: drag a card, open the drawer, add a note, open stats, and shrink to a phone width.
