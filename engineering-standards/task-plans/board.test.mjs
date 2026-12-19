#!/usr/bin/env node
/**
 * Tests for the task-plans board.
 *
 * Black box: a real board is started on an OS-assigned port against a real
 * temporary tree, and driven over HTTP. A write is only proven by reading the
 * artifact file back.
 *
 *   node --test engineering-standards/task-plans/board.test.mjs
 */

import { execFileSync, spawn } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, "..", "..", "skills", "task-plans", "scripts", "board.mjs");

/** Boards this file started; every one is killed when the run ends. */
const started = [];
after(() => {
  for (const board of started) board.proc.kill();
});

function repo(options = {}) {
  const root = mkdtempSync(join(tmpdir(), "task-plans-board-"));
  for (const folder of ["todo/features", "todo/fixes", "doing/features", "done/features"]) {
    mkdirSync(join(root, "task-plans", folder), { recursive: true });
  }
  writeFileSync(
    join(root, "task-plans/todo/scratch.md"),
    ["# Scratch", "", "- A point that wraps onto", "  a second line.", "", "## Older", "", "* A starred point.", ""].join("\n"),
  );
  if (options.deferred) {
    mkdirSync(join(root, "task-plans/todo/deferred"), { recursive: true });
    writeFileSync(
      join(root, "task-plans/todo/deferred/2026-01-04-1000-delta.md"),
      ["---", "created: 2026-01-04 10:00", "created_by: tester", "summary: Parked task", "---", "", "## Context", "", "Because.", "", "## Plan", "", "- [ ] One item", ""].join("\n"),
    );
  }
  if (options.secondDone) {
    writeFileSync(
      join(root, "task-plans/done/features/2026-01-05-1000-epsilon.md"),
      ["---", "created: 2026-01-05 10:00", "created_by: tester", "summary: Another finished task", "category: features", "---", "", "## Context", "", "Because.", "", "## Plan", "", "- [x] One item", "", "## Outcome", "", "Done.", ""].join("\n"),
    );
    writeFileSync(
      join(root, "task-plans/done/features/2026-01-06-1000-zeta.md"),
      ["---", "created: 2026-01-06 10:00", "created_by: tester", "summary: A third finished task", "category: features", "---", "", "## Context", "", "Because.", "", "## Plan", "", "- [x] One item", "", "## Outcome", "", "Done.", ""].join("\n"),
    );
  }
  writeFileSync(
    join(root, "task-plans/todo/features/2026-01-01-1000-alpha.md"),
    [
      "---",
      "created: 2026-01-01 10:00",
      "created_by: tester",
      "summary: First task",
      "category: features",
      "---",
      "",
      "## Context",
      "",
      "Because.",
      "",
      "## Plan",
      "",
      "- [ ] One item",
      "",
      "---",
      "",
      "## Outcome",
      "",
      "Done.",
      "",
    ].join("\n"),
  );
  writeFileSync(
    join(root, "task-plans/todo/fixes/2026-01-02-1000-beta.md"),
    [
      "---",
      "created: 2026-01-02 10:00",
      "created_by: tester",
      "summary: Second task",
      "category: fixes",
      "---",
      "",
      "## Context",
      "",
      "Because.",
      "",
      "## Plan",
      "",
      "- [ ] One item",
      "- [x] Two item",
      "",
      "---",
      "",
      "## Outcome",
      "",
      "Done.",
      "",
    ].join("\n"),
  );
  return root;
}

/** Starts a board in `cwd` and resolves with its URL parts and process. */
function startBoard(cwd, script = SCRIPT) {
  const proc = spawn(process.execPath, [script, "--port", "0"], { cwd, stdio: ["ignore", "pipe", "pipe"] });
  const board = { proc, port: 0, token: "" };
  started.push(board);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("the board did not start")), 10_000);
    proc.stdout.setEncoding("utf8");
    proc.stdout.on("data", (chunk) => {
      const found = /open\s+http:\/\/127\.0\.0\.1:(\d+)\/#([0-9a-f]{16,})/.exec(chunk);
      if (!found) return;
      clearTimeout(timer);
      board.port = Number(found[1]);
      board.token = found[2];
      resolve(board);
    });
    proc.stderr.on("data", (chunk) => process.stderr.write(chunk));
  });
}

function call(board, path, { token = board.token, method, body } = {}) {
  const headers = {};
  if (token !== null) headers["x-token"] = token;
  if (body) headers["content-type"] = "application/json";
  return fetch(`http://127.0.0.1:${board.port}${path}`, {
    method: method ?? (body ? "POST" : "GET"),
    headers,
    body: body ? JSON.stringify(body) : undefined,
  }).then(async (res) => ({ status: res.status, payload: await res.json().catch(() => null) }));
}

/** Reads an artifact back from the tree. `path` is relative to task-plans/. */
function read(root, path) {
  return readFileSync(join(root, "task-plans", path), "utf8");
}

test("GET / serves one self-contained page", async () => {
  const root = repo();
  const board = await startBoard(root);
  const res = await fetch(`http://127.0.0.1:${board.port}/`);
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /^text\/html/);
  assert.match(html, /<title>task-plans<\/title>/);
  assert.match(html, /<h1>task-plans<\/h1>/);
  assert.match(html, /id="board"/);
  assert.match(html, /id="drawer"/);
  assert.equal(html.includes("http://"), false, "the page must not load anything over the network");
  assert.equal(html.includes("<script src"), false, "the page must not load a script file");
  // Stacked columns have no row to share, so the flex basis that sizes them side by side
  // must be dropped, or every column reserves that height instead.
  assert.match(html, /@media \(max-width:52rem\)\{\.board\{flex-direction:column\}\.col\{flex:0 0 auto/, "narrow screens stack the columns");
});

test("the check output panel is reachable without a card open", async () => {
  const board = await startBoard(repo());
  const html = await fetch(`http://127.0.0.1:${board.port}/`).then((res) => res.text());
  const drawer = html.indexOf('<aside id="drawer"');
  const logbox = html.indexOf('<details id="logbox"');
  assert.ok(logbox !== -1, "the page has a check output panel");
  assert.ok(logbox < drawer, "the panel sits outside the drawer, which starts hidden");
  assert.match(html, /\$\("logbox"\)\.open=true/, "clicking validate opens the panel");
});

test("the page's inline script parses", async () => {
  const dir = mkdtempSync(join(tmpdir(), "task-plans-page-"));
  // Check what the browser actually receives, not a re-reading of the source.
  const board = await startBoard(repo());
  const html = await fetch(`http://127.0.0.1:${board.port}/`).then((res) => res.text());
  const start = html.indexOf("<script>") + "<script>".length;
  const body = html.slice(start, html.indexOf("</script>", start));
  assert.match(body, /function render\(/, "the inline script was extracted");
  const file = join(dir, "page.js");
  writeFileSync(file, body);
  try {
    execFileSync(process.execPath, ["--check", file], { encoding: "utf8" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("reads need only a loopback Host; writes need the token too", async () => {
  const root = repo();
  const board = await startBoard(root);
  // The URL without the fragment is the read-only board the help text promises.
  const read = await call(board, "/api/board", { token: null });
  assert.equal(read.status, 200);
  assert.equal(read.payload.artifacts.length, 2);
  const body = { path: "task-plans/todo/features/2026-01-01-1000-alpha.md", status: "doing" };
  for (const token of [null, "0".repeat(32)]) {
    const refused = await call(board, "/api/move", { token, method: "POST", body });
    assert.equal(refused.status, 403);
    assert.match(refused.payload.error, /Read-only/);
  }
  assert.equal((await call(board, "/api/check", { token: null, method: "POST", body: {} })).status, 403);
  assert.equal((await call(board, "/api/board", { token: "0".repeat(32) })).status, 200);

  // fetch refuses to set a Host header, so ask with node:http directly.
  const { default: http } = await import("node:http");
  const foreign = await new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port: board.port,
        path: "/api/board",
        headers: { host: "evil.example", "x-token": board.token },
      },
      (res) => {
        res.resume();
        resolve(res.statusCode);
      },
    );
    req.on("error", reject);
    req.end();
  });
  assert.equal(foreign, 403);
});

test("GET /api/board lists the tree without inventing folders", async () => {
  const root = repo();
  const board = await startBoard(root);
  const { status, payload } = await call(board, "/api/board");
  assert.equal(status, 200);
  // Newest file first inside a column; no column or category folder is invented.
  assert.deepEqual(
    payload.artifacts.map((a) => `${a.status}/${a.category}/${a.slug}`),
    ["todo/fixes/beta", "todo/features/alpha"],
  );
  assert.deepEqual(payload.categories, ["features", "fixes"]);
  // The pile of un-planned points: one entry per bullet, indented lines folded into it, newest first.
  assert.deepEqual(payload.scratch, [{ text: "A starred point." }, { text: "A point that wraps onto a second line." }]);
  const alpha = payload.artifacts.find((a) => a.slug === "alpha");
  assert.equal(alpha.path, "task-plans/todo/features/2026-01-01-1000-alpha.md");
  assert.equal(alpha.created, "2026-01-01 10:00");
  assert.equal(alpha.summary, "First task");
  assert.equal(alpha.stepsTotal, 1);
  assert.equal(alpha.stepsDone, 0);
  assert.equal(alpha.issue, null);
  assert.match(alpha.sha, /^[0-9a-f]{64}$/);
  assert.equal(payload.artifacts.find((a) => a.slug === "beta").stepsDone, 1);
});

test("a tree without todo/scratch.md is an empty pile, not an error", async () => {
  const root = repo();
  rmSync(join(root, "task-plans/todo/scratch.md"));
  const board = await startBoard(root);
  assert.deepEqual((await call(board, "/api/board")).payload.scratch, []);
});

test("the categories are the folder names of this tree", async () => {
  const root = repo();
  mkdirSync(join(root, "task-plans/todo/accessibility"), { recursive: true });
  mkdirSync(join(root, "task-plans/doing/deferred"), { recursive: true });
  const board = await startBoard(root);
  // Sorted, deduplicated across statuses, and todo/deferred is a status and not a category.
  assert.deepEqual((await call(board, "/api/board")).payload.categories, ["accessibility", "features", "fixes"]);
});

test("GET /api/artifact returns the content, the steps and the sha", async () => {
  const root = repo();
  const board = await startBoard(root);
  const path = "task-plans/todo/features/2026-01-01-1000-alpha.md";
  const { status, payload } = await call(board, `/api/artifact?path=${path}`);
  assert.equal(status, 200);
  assert.match(payload.content, /## Plan/);
  assert.equal(payload.steps.length, 1);
  assert.deepEqual(
    { n: payload.steps[0].n, done: payload.steps[0].done, text: payload.steps[0].text },
    { n: 1, done: false, text: "One item" },
  );
  assert.equal(payload.issue, null);
  assert.equal(payload.content.includes("http://"), false);

  for (const bad of ["etc/passwd", "../../etc/passwd", "todo/features", "todo/features/x.txt", "nope/x.md"]) {
    assert.equal((await call(board, `/api/artifact?path=${bad}`)).status, 400, `${bad} must be rejected`);
  }
  assert.equal((await call(board, "/api/artifact")).status, 400);
  assert.equal((await call(board, "/api/artifact?path=task-plans/todo/features/2026-01-09-1000-ghost.md")).status, 404);
});

test("POST /api/step ticks a Plan item in the file", async () => {
  const root = repo();
  const board = await startBoard(root);
  const path = "task-plans/todo/features/2026-01-01-1000-alpha.md";
  const { payload } = await call(board, `/api/artifact?path=${path}`);
  assert.equal((await call(board, "/api/step", { body: { path, n: 1, state: "done", sha: payload.sha } })).status, 200);
  assert.match(read(root, "todo/features/2026-01-01-1000-alpha.md"), /^- \[x\] One item$/m);

  // The sha moved with the write, so the same request is now stale.
  assert.equal((await call(board, "/api/step", { body: { path, n: 1, state: "open", sha: payload.sha } })).status, 409);
  const fresh = (await call(board, `/api/artifact?path=${path}`)).payload;
  assert.equal((await call(board, "/api/step", { body: { path, n: 2, state: "done", sha: fresh.sha } })).status, 422);
  assert.equal((await call(board, "/api/step", { body: { path, n: 1, state: "maybe", sha: fresh.sha } })).status, 400);
  assert.equal((await call(board, "/api/step", { body: { path, n: "x", state: "done", sha: fresh.sha } })).status, 400);
  const ghost = "task-plans/todo/features/2026-01-09-1000-ghost.md";
  assert.equal((await call(board, "/api/step", { body: { path: ghost, n: 1, state: "done", sha: fresh.sha } })).status, 404);
});

test("POST /api/edit rewrites summary, issue and pr, and refuses anything else", async () => {
  const root = repo();
  const board = await startBoard(root);
  const path = "task-plans/todo/features/2026-01-01-1000-alpha.md";
  const sha = (await call(board, `/api/artifact?path=${path}`)).payload.sha;
  assert.equal(
    (await call(board, "/api/edit", { body: { path, sha, summary: "Needs: a colon", issue: 42, pr: 7 } })).status,
    200,
  );
  const text = read(root, "todo/features/2026-01-01-1000-alpha.md");
  assert.match(text, /^summary: 'Needs: a colon'$/m);
  assert.match(text, /^issue: 42$/m);
  assert.match(text, /^pr: 7$/m);

  const next = (await call(board, `/api/artifact?path=${path}`)).payload.sha;
  assert.equal((await call(board, "/api/edit", { body: { path, sha: next } })).status, 400);
  assert.equal((await call(board, "/api/edit", { body: { path, sha: next, issue: "abc" } })).status, 400);
  assert.equal((await call(board, "/api/edit", { body: { path, sha: next, summary: "two\nlines" } })).status, 400);
  assert.equal((await call(board, "/api/edit", { body: { path, sha: "0".repeat(64), summary: "x" } })).status, 409);
});

test("POST /api/move moves the file, keeps the category, and honours deferred", async () => {
  const root = repo();
  const board = await startBoard(root);
  const path = "task-plans/todo/fixes/2026-01-02-1000-beta.md";
  const sha = (await call(board, `/api/artifact?path=${path}`)).payload.sha;
  assert.equal((await call(board, "/api/move", { body: { path, status: "doing", category: "features", sha } })).status, 200);
  assert.match(read(root, "doing/features/2026-01-02-1000-beta.md"), /Second task/);

  // Only a todo/ artifact can be deferred, because todo/deferred/ is where the pile lives.
  const moved = "task-plans/doing/features/2026-01-02-1000-beta.md";
  const next = (await call(board, `/api/artifact?path=${moved}`)).payload.sha;
  assert.equal((await call(board, "/api/move", { body: { path: moved, status: "deferred", sha: next } })).status, 400);

  const back = (await call(board, `/api/artifact?path=${moved}`)).payload.sha;
  assert.equal((await call(board, "/api/move", { body: { path: moved, status: "todo", sha: back } })).status, 200);
  const todoAgain = "task-plans/todo/features/2026-01-02-1000-beta.md";
  const fresh = (await call(board, `/api/artifact?path=${todoAgain}`)).payload.sha;
  // deferred has no categories, so the board drops the one the page still holds.
  assert.equal(
    (await call(board, "/api/move", { body: { path: todoAgain, status: "deferred", category: "features", sha: fresh } })).status,
    200,
  );
  assert.match(read(root, "todo/deferred/2026-01-02-1000-beta.md"), /Second task/);

  const deferred = "task-plans/todo/deferred/2026-01-02-1000-beta.md";
  const last = (await call(board, `/api/artifact?path=${deferred}`)).payload.sha;
  assert.equal((await call(board, "/api/move", { body: { path: deferred, status: "archived", sha: last } })).status, 400);
  assert.equal(
    (await call(board, "/api/move", { body: { path: deferred, status: "todo", category: "Bad Name", sha: last } })).status,
    400,
  );
  assert.equal(
    (await call(board, "/api/move", { body: { path: "task-plans/nope/2026-01-02-1000-beta.md", status: "todo", sha: last } })).status,
    400,
  );
});

test("a move that leaves a stale path is 422 and the file still moved", async () => {
  const root = repo();
  mkdirSync(join(root, "docs"));
  writeFileSync(join(root, "docs/note.md"), "See task-plans/todo/features/2026-01-01-1000-alpha.md\n");
  const board = await startBoard(root);
  const path = "task-plans/todo/features/2026-01-01-1000-alpha.md";
  const sha = (await call(board, `/api/artifact?path=${path}`)).payload.sha;
  const res = await call(board, "/api/move", { body: { path, status: "done", category: "features", sha } });
  assert.equal(res.status, 422);
  assert.match(res.payload.error, /docs\/note\.md:1: names todo\/features/);
  assert.match(read(root, "done/features/2026-01-01-1000-alpha.md"), /First task/);
});

test("a move into done/ without an Outcome is 422 and the file still moved", async () => {
  const root = repo();
  writeFileSync(
    join(root, "task-plans/todo/features/2026-01-03-1000-gamma.md"),
    [
      "---",
      "created: 2026-01-03 10:00",
      "created_by: tester",
      "summary: No outcome",
      "---",
      "",
      "## Context",
      "",
      "Because.",
      "",
      "## Plan",
      "",
      "- [ ] One item",
      "",
    ].join("\n"),
  );
  const board = await startBoard(root);
  const path = "task-plans/todo/features/2026-01-03-1000-gamma.md";
  const sha = (await call(board, `/api/artifact?path=${path}`)).payload.sha;
  const res = await call(board, "/api/move", { body: { path, status: "done", category: "features", sha } });
  assert.equal(res.status, 422);
  assert.match(res.payload.error, /Outcome/);
  assert.match(read(root, "done/features/2026-01-03-1000-gamma.md"), /No outcome/);
});

test("a body that is not a JSON object is 400", async () => {
  const board = await startBoard(repo());
  for (const body of ["null", "[]", "7", "{nope"]) {
    const res = await fetch(`http://127.0.0.1:${board.port}/api/move`, {
      method: "POST",
      headers: { "x-token": board.token, "content-type": "application/json" },
      body,
    });
    assert.equal(res.status, 400, body);
  }
});

test("the board starts from a folder whose path holds a space", async () => {
  const home = mkdtempSync(join(tmpdir(), "task plans board "));
  cpSync(join(HERE, "..", "..", "skills", "task-plans"), join(home, "skill"), { recursive: true });
  const root = repo();
  const board = await startBoard(root, join(home, "skill", "scripts", "board.mjs"));
  assert.equal((await call(board, "/api/board")).status, 200);
  rmSync(home, { recursive: true, force: true });
});

test("POST /api/check reports the whole tree without touching it", async () => {
  const root = repo();
  const board = await startBoard(root);
  const clean = await call(board, "/api/check", { body: {} });
  assert.equal(clean.status, 200);
  assert.equal(clean.payload.ok, true);

  writeFileSync(join(root, "task-plans/todo/features/2026-01-03-1000-broken.md"), "## Plan\n\n- [ ] x\n");
  const dirty = await call(board, "/api/check", { body: {} });
  assert.equal(dirty.status, 200);
  assert.equal(dirty.payload.ok, false);
  assert.match(dirty.payload.out, /2026-01-03-1000-broken\.md/);
});

/**
 * Runs the page the browser receives against a stub DOM, so the rendering and the drag rules
 * are proven as behaviour rather than as text in the file.
 */
async function page(root) {
  const board = await startBoard(root);
  const html = await fetch(`http://127.0.0.1:${board.port}/`).then((res) => res.text());
  const start = html.indexOf("<script>") + "<script>".length;
  const script = html.slice(start, html.indexOf("</script>", start));

  const els = new Map();
  const byId = (id) => {
    if (!els.has(id)) {
      els.set(id, {
        id,
        innerHTML: "",
        textContent: "",
        dataset: {},
        style: {},
        className: "",
        open: false,
        focused: false,
        own: new Map(),
        addEventListener(type, fn) {
          this.own.set(type, fn);
        },
        focus() {
          this.focused = true;
        },
        classList: { add() {}, remove() {}, contains: () => false },
      });
    }
    return els.get(id);
  };
  const listeners = new Map();
  const document = { getElementById: byId, addEventListener: (type, fn) => listeners.set(type, fn), querySelector: () => null };
  const window = {};
  const location = { hash: `#${board.token}` };
  const http = (path, init) => fetch(`http://127.0.0.1:${board.port}${path}`, init);
  new Function("window", "document", "location", "fetch", "CSS", script)(window, document, location, http, {
    escape: (s) => String(s).replace(/[^a-zA-Z0-9_-]/g, "\\$&"),
  });
  // load() runs at the end of the script and is not reachable from here, so wait for its render.
  for (let i = 0; i < 100 && !byId("board").innerHTML; i++) await new Promise((resolve) => setTimeout(resolve, 20));
  const column = (status) =>
    byId("board")
      .innerHTML.split("<section")
      .find((part) => part.startsWith(' class="col') && part.includes(` data-status=${status}`)) ?? "";
  return { root, html, board, els, listeners, column };
}

test("the board draws every status, plus a scratch column that cannot be written", async () => {
  const { els, column } = await page(repo());
  const boardHtml = els.get("board").innerHTML;
  assert.deepEqual(
    [...boardHtml.matchAll(/<section class="col[^"]*" data-status=(\w+)/g)].map((m) => m[1]),
    ["scratch", "todo", "doing", "done", "deferred"],
  );
  // deferred is shown while it is empty, or a deferred plan disappears from the board entirely.
  assert.match(column("deferred"), /class=empty>none</);
  // A scratch point is not tracked work: no card of it carries a path, and nothing on it writes.
  // Collapsed like any rail, so its newest point is the one on show.
  assert.match(column("scratch"), /<article class="card note"><p class=sum>A starred point\.<\/p><\/article>/);
  assert.doesNotMatch(column("scratch"), /data-path|data-act|draggable/);
  assert.match(column("todo"), /<article class=card data-path="task-plans\/todo\/fixes\/[^"]*" data-sha="[0-9a-f]{64}" data-category="fixes" draggable=true>/);
});

test("the category chips come from the tree", async () => {
  const { html, els, listeners } = await page(repo());
  const chips = els.get("cats").innerHTML;
  assert.deepEqual(
    [...chips.matchAll(/data-cat="?([a-z-]+)"?/g)].map((m) => m[1]),
    ["features", "fixes", "all"],
  );
  assert.match(chips, /data-cat="features"[^>]*>features<i>1<\/i>/, "the count is the artifacts in that category");
  assert.match(chips, /data-cat=all[^>]*aria-pressed=true/, "nothing picked means all is pressed");

  // Picking one category keeps only its artifacts; the scratch pile is not an artifact.
  listeners.get("click")({ target: { closest: (sel) => (sel === "#cats .chip" ? { dataset: { cat: "fixes" } } : null) } });
  const boardHtml = els.get("board").innerHTML;
  assert.match(boardHtml, /data-path="task-plans\/todo\/fixes\//);
  assert.doesNotMatch(boardHtml, /data-path="task-plans\/todo\/features\//);

  // The rules that keep a rail closed at every width, and the ones that reshape it when stacked.
  assert.match(html, /\.col\.rail\{flex:0 0 auto[\s\S]*?writing-mode:vertical-rl[\s\S]*?\.col\.rail:not\(\.open\) \.cards\{display:none\}/);
  assert.doesNotMatch(html, /@media[^{]*\{[^}]*\.col\.rail\{flex:0 0 auto/, "a rail is closed at every width, not only a wide one");
  assert.match(html, /@media \(max-width:52rem\)\{[\s\S]*?\.col\.rail:not\(\.open\)>h2\{writing-mode:horizontal-tb[^}]*min-height:0/, "stacked, a rail must not keep the tall sideways-title height");
});

test("a rail column is collapsed by default, and opens on its heading", async () => {
  // Nothing in the page reads the viewport width, so one run proves every width.
  const { column, listeners } = await page(repo({ deferred: true, secondDone: true }));
  for (const status of ["deferred", "scratch"]) {
    assert.match(column(status), /^ class="col rail" data-status=\w+>/, `${status} starts collapsed`);
    assert.match(column(status), /aria-expanded="false"/, `${status} says it is folded`);
    assert.ok(column(status).includes(`>click to open</span>`), "a collapsed rail says what the button does");
    const cards = (column(status).match(/<article/g) || []).length;
    assert.ok(cards <= 1, `${status} keeps at most one card in the DOM, and the CSS hides it`);
  }
  // The columns where work happens are never collapsed, so they carry no control.
  assert.match(column("todo"), /^ class="col" data-status=todo>/);
  assert.doesNotMatch(column("todo"), /<button type=button data-col/);

  // Clicking a rail button opens it; clicking it again closes it.
  const heading = (col) => ({ closest: (sel) => (sel === "button[data-col]" ? { dataset: { col } } : null) });
  await listeners.get("click")({ target: heading("deferred") });
  assert.match(column("deferred"), /^ class="col rail open" data-status=deferred>/);
  assert.match(column("deferred"), /aria-expanded="true"/);
  await listeners.get("click")({ target: heading("deferred") });
  assert.doesNotMatch(column("deferred"), / class="col rail open"/);
});

test("a filter opens only the columns where it matched", async () => {
  const { column, els, listeners } = await page(repo({ deferred: true, secondDone: true }));
  const clickChip = (cat) => listeners.get("click")({ target: { closest: (sel) => (sel === "#cats .chip" ? { dataset: { cat } } : null) } });
  const type = (text) => els.get("q").own.get("input")({ target: { value: text } });

  // A category cannot match a scratch note, so picking one must never open the scratch rail.
  clickChip("fixes");
  assert.doesNotMatch(column("scratch"), / class="col rail open"/, "a category pick does not open scratch");
  assert.match(column("todo"), /^ class="col" data-status=todo>/);
  assert.match(column("deferred"), /^ class="col rail" data-status=deferred>/, "a rail with nothing asked for stays closed under a filter");
  // A parked task has no category, so the chip is not about it: it stays in the pile, uncounted.
  assert.match(column("deferred"), /<span class=n>1<\/span>/);
  assert.match(column("deferred"), /delta\.md/);
  // Only a filter that hides something earns the n/m form.
  assert.match(column("todo"), /<span class=n>1\/\d<\/span>/);

  // A search that reaches into the scratch pile is what opens it.
  type("starred");
  assert.match(column("scratch"), / class="col rail open"/);
  assert.equal((column("scratch").match(/<article/g) || []).length, 1);

  // Clearing the filter restores the default: the rails fold again, on their own.
  type("");
  clickChip("all");
  assert.doesNotMatch(column("scratch"), / class="col rail open"/);
  assert.doesNotMatch(column("deferred"), / class="col rail open"/);
});

test("the done column keeps one card until it is opened, and the person's click beats a filter", async () => {
  const { column, els, listeners } = await page(repo({ deferred: true, secondDone: true }));
  const type = (text) => els.get("q").own.get("input")({ target: { value: text } });
  // Folded by default, and only offered as a control because there is more than one card to fold.
  assert.match(column("done"), /<button type=button data-col=done[^>]*aria-expanded="false"/);
  assert.match(column("done"), /click to show all/);
  assert.equal((column("done").match(/<article/g) || []).length, 1);

  const heading = (col) => ({ closest: (sel) => (sel === "button[data-col]" ? { dataset: { col } } : null) });
  await listeners.get("click")({ target: heading("done") });
  assert.equal((column("done").match(/<article/g) || []).length, 2);
  assert.match(column("done"), /click to hide/);

  // A hand-opened column stays open even when nothing matches any more, and a hand-closed one
  // stays closed even when the filter did match inside it.
  await listeners.get("click")({ target: heading("done") });
  type("task");
  assert.equal((column("done").match(/<article/g) || []).length, 1, "a closed column stays closed under a filter");
  await listeners.get("click")({ target: heading("done") });
  assert.equal((column("done").match(/<article/g) || []).length, 2, "opening it by hand shows the matches");
});

test("a heading offers a toggle only where clicking changes the screen", async () => {
  const { column, els, listeners } = await page(repo({ deferred: true, secondDone: true }));
  const type = (text) => els.get("q").own.get("input")({ target: { value: text } });
  const heading = (col) => ({ closest: (sel) => (sel === "button[data-col]" ? { dataset: { col } } : null) });

  // todo is never folded, so its heading is not a control at all. The two rails are, and so is
  // done, which has a second card to fold away.
  assert.equal(column("todo").includes("data-col="), false);
  for (const status of ["done", "deferred", "scratch"]) {
    assert.match(column(status), new RegExp(`<button type=button data-col=${status}`));
  }

  // A search leaves one card in done and none in deferred. Nothing is hidden any more, so neither
  // heading has anything to offer.
  type("epsilon");
  assert.equal((column("done").match(/<article/g) || []).length, 1);
  assert.match(column("done"), /<span class=n>1\/2<\/span>/);
  assert.equal(column("done").includes("data-col="), false, "one card is not foldable");
  assert.equal(column("deferred").includes("data-col="), false, "no card is not foldable");

  // Their own click beats the filter, and stays undoable: the control survives even when the
  // filter leaves a single match inside a column they folded away.
  type("");
  await listeners.get("click")({ target: heading("done") });
  type("epsilon");
  assert.match(column("done"), /<button type=button data-col=done[^>]*aria-expanded="true"/, "the filter does not undo their click");
  await listeners.get("click")({ target: heading("done") });
  assert.match(column("done"), /<button type=button data-col=done[^>]*aria-expanded="false"/, "a folded column keeps its control");
  assert.equal((column("done").match(/<article/g) || []).length, 1, "and stays folded");
});

test("a card cannot be dropped on the scratch column", async () => {
  const { root, listeners } = await page(repo());
  const path = "task-plans/todo/fixes/2026-01-02-1000-beta.md";
  const col = { dataset: { status: "scratch" }, classList: { add() {}, remove() {} } };
  let prevented = false;
  const event = {
    target: { closest: (sel) => (sel === ".col" ? col : null) },
    dataTransfer: { getData: () => path },
    preventDefault: () => (prevented = true),
  };

  await listeners.get("drop")(event);
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(prevented, false, "the scratch column is not a drop target");
  assert.match(read(root, "todo/fixes/2026-01-02-1000-beta.md"), /Second task/);
});

test("Escape closes the drawer", async () => {
  const { els, listeners } = await page(repo());
  const path = "task-plans/todo/fixes/2026-01-02-1000-beta.md";
  const open = { closest: (sel) => (sel === "button[data-act]" ? { dataset: { act: "open", path } } : null) };

  await listeners.get("click")({ target: open });
  // openDrawer fetches, so the drawer element only exists once that has landed.
  for (let i = 0; i < 100 && !(els.get("drawer") && els.get("drawer").dataset.open === "true"); i++) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  const drawer = els.get("drawer");
  assert.equal(drawer.dataset.open, "true", "open draws the drawer");

  listeners.get("keydown")({ key: "Escape" });
  assert.equal(drawer.dataset.open, "false", "Escape is a way out that needs no mouse");
});

test("a card carries one control per action, and the move row names only the destination", async () => {
  const { html, column } = await page(repo());
  const cardHtml = column("todo").split("<article").filter((p) => p.startsWith(" class=card")).map((p) => "<article" + p);
  assert.equal(cardHtml.length, 2, "the fixture has two todo cards");
  for (const one of cardHtml) {
    // The summary is the open control, so the row beneath it is not asked to repeat it.
    assert.match(one, /<button class=sum data-act=open data-path="[^"]*">/);
    assert.match(one, /<div class=acts><span class=mv>move<\/span>/);
    assert.deepEqual(
      [...one.matchAll(/<button data-act=move[^>]* data-to=(\w+)>(\w+)<\/button>/g)].map((m) => m[2]),
      ["doing", "deferred", "done"],
    );
    assert.equal((one.match(/data-act=open/g) || []).length, 1, "opening is not offered twice per card");
  }
  // The button is tinted with the colour of the column it moves to, which is why it needs no "to".
  assert.match(html, /\[data-status=todo\] \.acts \[data-to=doing\]\{border-color:var\(--doing\)/);
});

test("clicking anywhere on a card opens it, and a scratch note opens nothing", async () => {
  const { els, listeners, column } = await page(repo());
  const path = "task-plans/todo/fixes/2026-01-02-1000-beta.md";
  const click = (matched) =>
    listeners.get("click")({
      target: { closest: (sel) => (sel === matched[0] ? matched[1] : null) },
    });

  // A click on the card body, away from every button: the board behaves like a card you tap.
  await click([".card[data-path]", { dataset: { path } }]);
  for (let i = 0; i < 100 && !(els.get("drawer") && els.get("drawer").dataset.open === "true"); i++) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.equal(els.get("drawer").dataset.open, "true", "the card itself opens the drawer");

  // A scratch note has no path to open, so the same click on it lands nowhere.
  assert.ok(column("scratch").includes('<article class="card note">'), "the fixture has a scratch note");
  els.get("drawer").dataset.open = "false";
  await click([".card[data-path]", null]);
  assert.equal(els.get("drawer").dataset.open, "false", "a scratch note does not open the drawer");
});

test("slash focuses the filter, and Escape backs out of the drawer before it clears it", async () => {
  const { els, listeners } = await page(repo());
  const q = els.get("q");
  const path = "task-plans/todo/fixes/2026-01-02-1000-beta.md";

  listeners.get("keydown")({ key: "/", target: { tagName: "BODY" }, preventDefault() {} });
  assert.equal(q.focused, true, "/ reaches the filter from anywhere");

  // Typing in the filter must not eat a slash the person is typing into it.
  q.focused = false;
  listeners.get("keydown")({ key: "/", target: { tagName: "INPUT" }, preventDefault() {} });
  assert.equal(q.focused, false, "a slash typed in a field stays a slash");

  // Escape with the drawer open only closes the drawer; the filter survives for the next look.
  await listeners.get("click")({ target: { closest: (sel) => (sel === ".card[data-path]" ? { dataset: { path } } : null) } });
  for (let i = 0; i < 100 && !(els.get("drawer") && els.get("drawer").dataset.open === "true"); i++) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  const type = (text) => {
    q.value = text;
    q.own.get("input")({ target: q });
  };
  const filtered = () => !els.get("board").innerHTML.includes('data-path="task-plans/todo/features/');
  type("beta");
  assert.equal(filtered(), true, "the fixture has a card the filter hides");
  listeners.get("keydown")({ key: "Escape", target: q });
  assert.equal(els.get("drawer").dataset.open, "false", "the first Escape closes the drawer");
  assert.equal(filtered(), true, "and leaves the filter alone, since the drawer had the focus of the gesture");

  // The next Escape is the one that backs out of the filter.
  listeners.get("keydown")({ key: "Escape", target: q });
  assert.equal(q.value, "", "Escape in the filter clears it");
  assert.equal(filtered(), false, "and the board shows everything again");

  // The same key backs out of a category pick, and does it even when the focus is on a card,
  // because clicking a card moves the focus away from the filter.
  const cards = () => (els.get("board").innerHTML.match(/<article class=card data-path/g) || []).length;
  const before = cards();
  listeners.get("click")({ target: { closest: (sel) => (sel === "#cats .chip" ? { dataset: { cat: "features" } } : null) } });
  assert.ok(cards() < before, "the chip hides the cards of the other categories");
  listeners.get("keydown")({ key: "Escape", target: { tagName: "BODY" } });
  assert.equal(cards(), before, "Escape clears a chip too, wherever the focus is");
});

test("--help explains the board and stays short", () => {
  const help = execFileSync(process.execPath, [SCRIPT, "--help"], { encoding: "utf8" });
  assert.ok(help.split("\n").filter(Boolean).length <= 25, "--help must stay under 25 lines");
  assert.match(help, /--port/);
  assert.match(help, /token/);
});
