# Notes

Stray findings noticed during unrelated work. One short entry each. Not tracked
work — the user decides what graduates into an artifact.

- `node --test <directory>` fails with "Cannot find module" in a repo that has
  no package manifest (Node 22). Use the glob form:
  `node --test tests/task-plans/*.test.mjs`. The workflows and
  READMEs already do.
- When a test checks generated or served code, feed it the bytes the machine
  receives, not a hand-parsed copy of the source. The inline-script test read
  `board.mjs` and un-escaped the template literal by hand; it missed `\n`, so a
  broken page passed. Fetching `GET /` and running `node --check` on the
  extracted `<script>` fails on the real mistake.
- A write that partially succeeds needs its own status. `plans.mjs move` exits 1
  when the move stands but stale paths remain, which the board maps to 422. A
  client that treats any non-2xx as "nothing happened" leaves the UI showing the
  old state. Handle the partial success, show the report, then reload.
- `fetch` refuses to set a `Host` header and refuses a body on `GET`. Test a
  loopback `Host` guard with `node:http` directly, not with `fetch`.
- A headless Chrome is the fast way to check a hand-written page for a syntax
  error or a broken layout: `--headless=new --enable-logging=stderr` prints
  `Uncaught SyntaxError` from the page, and a DevTools target on
  `--remote-debugging-port` can measure the layout at a phone viewport without a
  browser automation install.
- `new URL(import.meta.url).pathname` keeps `%20` and a leading `/C:/` on
  Windows, so a script that derives its own folder from it breaks in any path
  with a space. Use `fileURLToPath(import.meta.url)`. `board.mjs` crashed on
  this until a test started it from a folder with a space in its name.
- Screenshots of a UI that writes must come from a throwaway copy of the data.
  The board's buttons really move files, so a capture pass that clicks `to done`
  mutates the tree and the next run photographs something else. Copy the folders
  to `/tmp`, shoot the read-only states first and the mutations last, and use a
  second copy when one shot needs a failure the first must not cause.
- A token the page reads from `location.hash` cannot be passed as a query
  parameter. A screenshot taken at `?token=…` shows a silently read-only board;
  it has to be `/#<token>`.
- A page whose logic lives in one inline `<script>` can be tested without a
  browser: fetch `GET /`, take the script out of the HTML, and run it with
  `new Function` against a stub `document` / `window`. Collected
  `addEventListener` callbacks and memoised element stubs are enough to assert
  what was rendered and to fire a click or a drop. It tests the bytes the
  browser receives, so a template-literal escaping mistake cannot hide.
- Two Chrome DevTools Protocol `Runtime.evaluate` traps when driving a page for
  screenshots: an async expression needs `awaitPromise: true` or the result is
  `undefined`, and an expression whose body begins with an object literal is
  mangled by shell quoting — send the script's contents from a file instead.
  Log the exception description; a silent `undefined` reads as a broken page.
- A page that re-renders with `innerHTML` invalidates every node a script
  cached. A loop that clicks a list of headings must re-query the still-closed
  ones each pass, or it clicks detached nodes and the second half of the state
  is never reached.
- A `min-height` set for a sideways title (`writing-mode:vertical-rl`) still
  applies when a media query flips the element to horizontal text, so a "one-line
  bar" measured 232px tall. Any rule that exists for one writing mode must be
  reset in the block that changes it, and only a measured screenshot shows the
  leak — the CSS reads as correct either way.
- A filter and a container's open state are two different questions. Deriving
  "is this group open" from "is a filter active" makes every group open on any
  pick, including ones the filter can never match. Ask separately what the
  filter matched (visibility), what it asked for (which group to open), and
  what the person clicked by hand (which wins over both).
- A disclosure control should exist only where clicking changes the screen. A
  collapsed rail that hides everything needs no card count to answer; a column
  that already shows its single match has nothing to reveal. Recompute the
  control after filtering, and keep it wherever a hand click would otherwise be
  impossible to undo.
- A screenshot that ships in documentation must come from a freshly built
  fixture. A scenario that moves or edits an artifact leaves a tree no reader
  will recognise, and the image looks like the tool corrupts work. Rebuild the
  fixture (or restart the app over a new one) immediately before any shot you
  intend to keep.
- Driving a page over CDP: `Page.navigate` to a URL that differs only in its
  hash is a no-op, so the page silently keeps the previous scenario's state and
  a later screenshot photographs the wrong thing. For a real reload, navigate
  to `about:blank` first, then to the URL.
- A `data-*` flag that a handler writes is `undefined` until that handler runs
  once. Asserting a freshly loaded page with `el.dataset.open === "false"`
  passes only by accident; compare with `!== "true"`.
- `pngquant` refuses `--ext` together with `-o`. Pick one: `--ext` writes next
  to each input, `-o` needs a `%d`-style name for a batch.
- A keyboard shortcut must not depend on where the focus landed. If any click
  on the page moves focus out of the field the shortcut belongs to, `Escape`
  has to work from anywhere, or the state it exists to undo can never be undone.
- A card whose buttons are all shaped the same reads as a control panel, not as
  a piece of work. One control that opens the detail view, plus a row labelled
  once and coloured by destination, leaves the card looking like the thing.
- A container that carries a data-* flag (the drawer's `data-open="true"`) matches `closest('[data-open]')` from every click inside it. Give link-like attributes names no container uses (`data-goto`), or every click in the drawer fires the link handler with the flag's value.
- A CSS rule that sets `display` on an element type (`label { display: flex }`) beats the `hidden` attribute, because the browser hides it with a plain `display: none` of lower specificity. A page that toggles `hidden` needs `[hidden] { display: none !important; }`.
- A fresh clone of a newly adopted repository has no empty category folders, so `plans.mjs new` refuses a category until one card in it is committed; the message says to create the folder
