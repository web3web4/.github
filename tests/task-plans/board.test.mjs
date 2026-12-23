// Tests for skills/task-plans/scripts/board.mjs and its page. Run: node --test tests/task-plans/board.test.mjs
// The server is tested over real HTTP, in-process and as a started process. The page's logic lives in
// board/view.mjs, which has no DOM and is imported here directly, and so is the preview renderer
// with no window, where raw HTML is escaped instead of sanitised. Not shipped to consumers.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { request, createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPTS = fileURLToPath(new URL("../../skills/task-plans/scripts/", import.meta.url));
const BOARD = join(SCRIPTS, "board.mjs");
const { createApp } = await import(BOARD);
const view = await import(join(SCRIPTS, "board", "view.mjs"));
const { createRenderer } = await import(join(SCRIPTS, "board", "markdown.mjs"));
// No window, so this renderer escapes raw HTML; with one, DOMPurify cleans it instead.
const markdown = createRenderer(null);
const FRONT = "---\ncreated: 2026-01-01 10:00\n---\n\n";
const OUTCOME = "\n---\n\n## Outcome\n\nDone.\n";
const TOKEN = "0123456789abcdef";
const made = [];
const servers = [];
after(() => {
  servers.forEach((s) => s.close());
  made.forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

// A repository as a consumer has it: the tree, and the same skill vendored, so the board may write.
function tree(files = {}, prefix = "board-test-", { parent = null, name = null, skill = true } = {}) {
  let dir;
  if (parent) {
    dir = join(parent, name);
    mkdirSync(dir);
  } else {
    dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
    made.push(dir);
  }
  if (skill) cpSync(join(SCRIPTS, "lib"), join(dir, ".agents/skills/task-plans/scripts/lib"), { recursive: true });
  for (const status of ["todo", "doing", "review", "done"]) {
    for (const category of ["features", "fixes"]) mkdirSync(join(dir, "task-plans", status, category), { recursive: true });
  }
  for (const [path, text] of Object.entries(files)) writeFileSync(join(dir, "task-plans", path), text);
  return dir;
}

async function serve(dir, options = {}) {
  const roots = [dir].flat().map((d) => join(d, "task-plans"));
  const server = createServer(createApp(roots, { token: TOKEN, name: "tester", ...options }));
  servers.push(server);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (path, body, token = TOKEN) => {
    const init = body === undefined ? { headers: { "x-token": token } } : { method: "POST", headers: { "x-token": token, "content-type": "application/json" }, body: JSON.stringify(body) };
    const res = await fetch(base + path, init);
    const text = await res.text();
    return { status: res.status, headers: res.headers, text, json: text.startsWith("{") || text.startsWith("[") ? JSON.parse(text) : null };
  };
  return { base, call, port: server.address().port };
}

const read = (dir, path) => readFileSync(join(dir, path), "utf8");
const stateDir = (dir) => join(dir, "task-plans/card-data");
const stateOf = (dir) =>
  existsSync(stateDir(dir))
    ? readdirSync(stateDir(dir))
        .filter((name) => name.endsWith(".json"))
        .sort()
        .map((name) => ({ file: name.replace(/\.json$/, ".md"), ...JSON.parse(read(dir, `task-plans/card-data/${name}`)) }))
    : [];

// ------------------------------------------------------------------ server

test("GET / and the page assets are the only files served, with a strict content policy", async () => {
  const { call } = await serve(tree());
  const page = await call("/");
  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-type"), /^text\/html/);
  assert.match(page.headers.get("content-security-policy"), /script-src 'self'/);
  assert.match(page.text, /<script type="module" src="\/app\.mjs"><\/script>/);
  assert.doesNotMatch(page.text, /<script>|style=/, "no inline script or style, so the policy can forbid both");
  for (const asset of ["/app.mjs", "/view.mjs", "/markdown.mjs", "/markdown-it.mjs", "/purify.mjs", "/board.css"])
    assert.equal((await call(asset)).status, 200, asset);
  for (const path of ["/plans.mjs", "/lib/ops.mjs", "/../plans.mjs", "/task-plans/notes.md", "/index.html"]) assert.equal((await call(path)).status, 404, path);
});

test("the page script parses, and every element it looks up exists in the page or in markup it writes", () => {
  const app = readFileSync(join(SCRIPTS, "board", "app.mjs"), "utf8");
  const html = readFileSync(join(SCRIPTS, "board", "index.html"), "utf8");
  const files = ["app.mjs", "view.mjs", "markdown.mjs", "markdown-it.mjs", "purify.mjs"];
  for (const file of files) assert.equal(spawnSync(process.execPath, ["--check", join(SCRIPTS, "board", file)]).status, 0, file);
  const ids = [...app.matchAll(/\$\("([\w-]+)"\)/g)].map((m) => m[1]);
  for (const id of new Set(ids)) assert.ok(html.includes(`id="${id}"`) || app.includes(`id=${id}`) || app.includes(`.id = "${id}"`), `#${id} is looked up but never created`);
});

test("a request whose Host is not loopback is refused before anything else", async () => {
  const { port } = await serve(tree());
  // fetch() refuses to set Host, so this one request goes through node:http.
  const status = await new Promise((done, fail) => {
    const req = request({ host: "127.0.0.1", port, path: "/api/board", headers: { host: "evil.example" } }, (res) => done(res.statusCode));
    req.on("error", fail);
    req.end();
  });
  assert.equal(status, 403);
});

test("a request whose path is not a URL is refused and the board keeps running", async () => {
  const { port, call } = await serve(tree());
  const status = await new Promise((done, fail) => {
    const req = request({ host: "127.0.0.1", port, path: "//[" }, (res) => done(res.statusCode));
    req.on("error", fail);
    req.end();
  });
  assert.equal(status, 400);
  assert.equal((await call("/api/board")).status, 200);
});

test("reads need no token; every write needs it, and a refused write changes nothing", async () => {
  const dir = tree({ "todo/fixes/2026-01-01-1000-a.md": FRONT });
  const { call } = await serve(dir);
  assert.equal((await call("/api/board", undefined, "")).status, 200);
  assert.equal((await call("/api/check", undefined, "")).status, 200);
  const denied = await call("/api/move", { path: "task-plans/todo/fixes/2026-01-01-1000-a.md", status: "doing" }, "wrong");
  assert.equal(denied.status, 403);
  assert.ok(existsSync(join(dir, "task-plans/todo/fixes/2026-01-01-1000-a.md")));
  const { call: open } = await serve(dir, { token: "" });
  assert.equal((await open("/api/notes/add", { text: "x" }, "")).status, 403, "a board started without a token cannot write");
});

test("a path that also exists under the working folder still opens the card of the chosen repository", async () => {
  const card = "todo/fixes/2026-01-01-1000-a.md";
  const here = tree({ [card]: FRONT });
  const there = tree({ [card]: FRONT });
  const { show } = await import(join(SCRIPTS, "lib", "ops.mjs"));
  const cwd = process.cwd();
  process.chdir(here);
  try {
    assert.equal(show(join(there, "task-plans"), `task-plans/${card}`).file, "2026-01-01-1000-a.md");
  } finally {
    process.chdir(cwd);
  }
});

test("GET /api/board returns the cards in board order, the categories, the notes and a version", async () => {
  const dir = tree({
    "todo/fixes/2026-01-01-1000-a.md": FRONT,
    "todo/features/2026-01-02-1000-b.md": FRONT,
    "done/fixes/2026-01-03-1000-c.md": FRONT + OUTCOME,
    "todo/notes.md": "# Notes\n\n## Ideas\n\n- One\n",
  });
  mkdirSync(stateDir(dir));
  writeFileSync(join(stateDir(dir), "2026-01-02-1000-b.json"), '{ "priority": "critical" }\n');
  const { call } = await serve(dir, { wip: 2 });
  const { json } = await call("/api/board");
  assert.deepEqual(
    json.cards.map((c) => [c.status, c.slug, c.priority]),
    [
      ["todo", "b", "critical"],
      ["todo", "a", null],
      ["done", "c", null],
    ],
  );
  assert.deepEqual(json.categories, ["features", "fixes"]);
  assert.deepEqual(
    json.notes.entries.map((e) => [e.section, e.text]),
    [["Ideas", "One"]],
  );
  assert.equal(json.wip, 2);
  assert.equal(json.by, "tester");
  assert.match(json.version, /^[0-9a-f]{16}$/);
});

test("the version and the counts change when an agent changes the tree, so the page can follow", async () => {
  const dir = tree({ "todo/fixes/2026-01-01-1000-a.md": FRONT });
  const { call } = await serve(dir);
  const repo = async () => (await call("/api/repos")).json.repos[0];
  const first = await repo();
  assert.deepEqual(first.counts, { todo: 1, doing: 0, review: 0, blocked: 0 });
  spawnSync(process.execPath, [join(SCRIPTS, "plans.mjs"), "move", "a", "doing"], { cwd: dir });
  const second = await repo();
  assert.notEqual(first.version, second.version);
  assert.deepEqual(second.counts, { todo: 0, doing: 1, review: 0, blocked: 0 });
  assert.equal((await repo()).version, second.version, "nothing changed, nothing new");
});

test("one board serves many repositories by id: reads and writes go to the named one only", async () => {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), "board-many-")));
  made.push(parent);
  const a = tree({ "todo/fixes/2026-01-01-1000-a.md": FRONT }, "", { parent, name: "alpha" });
  const b = tree({ "todo/fixes/2026-01-01-1000-b.md": FRONT }, "", { parent, name: "beta" });
  const twin = join(parent, "other");
  mkdirSync(twin);
  const c = tree({ "doing/fixes/2026-01-01-1000-c.md": FRONT }, "", { parent: twin, name: "alpha" });
  const { call } = await serve([a, b, c, a]);
  const listed = (await call("/api/repos")).json;
  assert.equal(listed.start, "alpha");
  assert.deepEqual(listed.repos.map((r) => [r.id, r.path, r.writable]), [["alpha", a, true], ["beta", b, true], ["alpha-2", c, true]], "a twin folder name gets a suffix, a repeated root is listed once");
  assert.deepEqual((await call("/api/board?repo=beta")).json.cards.map((c) => c.slug), ["b"]);
  assert.deepEqual((await call("/api/board")).json.cards.map((c) => c.slug), ["a"], "no repo: the first one");
  const moved = await call("/api/move", { repo: "beta", path: "task-plans/todo/fixes/2026-01-01-1000-b.md", status: "doing" });
  assert.equal(moved.status, 200, moved.text);
  assert.ok(existsSync(join(b, "task-plans/doing/fixes/2026-01-01-1000-b.md")));
  assert.ok(existsSync(join(a, "task-plans/todo/fixes/2026-01-01-1000-a.md")), "the other repository is untouched");
  assert.equal((await call("/api/board?repo=gamma")).status, 404);
  assert.equal((await call("/api/move", { repo: b, path: "task-plans/doing/fixes/2026-01-01-1000-b.md", status: "todo" })).status, 404, "a path is not an id");
  const all = (await call("/api/overview")).json.repos;
  assert.deepEqual(all.map((r) => [r.id, r.cards.map((x) => x.slug)]), [["alpha", []], ["beta", ["b"]], ["alpha-2", ["c"]]], "the overview holds doing and review only");
});

test("a repository with another copy of the skill is read-only until it has the same one", async () => {
  const dir = tree({ "todo/fixes/2026-01-01-1000-a.md": FRONT }, "board-old-", { skill: false });
  const { call } = await serve(dir);
  const bare = (await call("/api/repos")).json.repos[0];
  assert.deepEqual([bare.writable, bare.reason], [false, "it has no task-plans skill with the board scripts"]);
  assert.equal((await call("/api/board")).status, 200, "reading still works");
  const lib = join(dir, ".agents/skills/task-plans/scripts/lib");
  cpSync(join(SCRIPTS, "lib"), lib, { recursive: true });
  appendFileSync(join(lib, "ops.mjs"), "// another version\n");
  const old = (await call("/api/board")).json;
  assert.equal(old.writable, false);
  assert.match(old.reason, /differs from this board's: run npx skills update/);
  const refused = await call("/api/move", { path: "task-plans/todo/fixes/2026-01-01-1000-a.md", status: "doing" });
  assert.equal(refused.status, 403);
  assert.match(refused.json.error, /is read-only: its task-plans skill differs/);
  assert.ok(existsSync(join(dir, "task-plans/todo/fixes/2026-01-01-1000-a.md")));
  cpSync(join(SCRIPTS, "lib", "ops.mjs"), join(lib, "ops.mjs"));
  assert.equal((await call("/api/move", { path: "task-plans/todo/fixes/2026-01-01-1000-a.md", status: "doing" })).status, 200, "updated: writable without a restart");
});

test("POST /api/move moves, places next to a card, records the board's name, and refuses review/ without an Outcome", async () => {
  const dir = tree({
    "todo/fixes/2026-01-01-1000-a.md": FRONT,
    "doing/fixes/2026-01-01-1100-b.md": FRONT,
    "doing/fixes/2026-01-01-1200-c.md": FRONT,
  });
  const { call } = await serve(dir);
  const moved = await call("/api/move", { path: "task-plans/todo/fixes/2026-01-01-1000-a.md", status: "doing", before: "task-plans/doing/fixes/2026-01-01-1200-c.md" });
  assert.equal(moved.status, 200, moved.text);
  assert.equal(moved.json.to, "task-plans/doing/fixes/2026-01-01-1000-a.md");
  const order = (await call("/api/board")).json.cards.map((c) => c.slug);
  assert.deepEqual(order, ["b", "a", "c"]);
  const a = stateOf(dir).find((e) => e.file.endsWith("-a.md"));
  assert.equal(a.owner, "tester");
  assert.equal(a.moves.at(-1).by, "tester");
  const refused = await call("/api/move", { path: "task-plans/doing/fixes/2026-01-01-1100-b.md", status: "review" });
  assert.equal(refused.status, 422);
  assert.match(refused.json.error, /no filled ## Outcome/);
  assert.ok(existsSync(join(dir, "task-plans/doing/fixes/2026-01-01-1100-b.md")));
  assert.equal((await call("/api/move", { path: "task-plans/doing/fixes/2026-01-01-1100-b.md", status: "archived" })).status, 400);
  assert.equal((await call("/api/move", { path: "/etc/passwd", status: "done" })).status, 400);
});

test("a move that leaves a stale path answers 200 with the report: the file did move", async () => {
  const dir = tree({ "doing/fixes/2026-01-01-1000-a.md": FRONT + OUTCOME });
  writeFileSync(join(dir, "notes.md"), "See task-plans/doing/fixes/2026-01-01-1000-a.md\n");
  const { call } = await serve(dir);
  const r = await call("/api/move", { path: "task-plans/doing/fixes/2026-01-01-1000-a.md", status: "review" });
  assert.equal(r.status, 200);
  assert.match(r.json.stale[0], /^notes\.md:1: names doing\/fixes\//);
});

test("POST /api/order and /api/set write the card's data file and leave the artifact alone", async () => {
  const dir = tree({ "todo/fixes/2026-01-01-1000-a.md": FRONT, "todo/fixes/2026-01-01-1100-b.md": FRONT });
  const { call } = await serve(dir);
  const before = read(dir, "task-plans/todo/fixes/2026-01-01-1000-a.md");
  assert.equal((await call("/api/order", { path: "task-plans/todo/fixes/2026-01-01-1100-b.md", top: true })).status, 200);
  const set = await call("/api/set", { path: "task-plans/todo/fixes/2026-01-01-1000-a.md", priority: "medium", owner: "Ann", reviewer: "Bo", blocked: "a question", depends: "b" });
  assert.equal(set.status, 200, set.text);
  assert.equal(read(dir, "task-plans/todo/fixes/2026-01-01-1000-a.md"), before);
  const card = (await call("/api/board")).json.cards.find((c) => c.slug === "a");
  assert.deepEqual([card.priority, card.owner, card.reviewer, card.blocked, card.waitingOn.map((w) => w.file)], ["medium", "Ann", "Bo", "a question", ["2026-01-01-1100-b.md"]]);
  assert.equal((await call("/api/set", { path: "task-plans/todo/fixes/2026-01-01-1000-a.md", priority: 1 })).status, 400, "types are checked");
  assert.equal((await call("/api/set", { path: "task-plans/todo/fixes/2026-01-01-1000-a.md", priority: "urgent" })).status, 400);
});

test("content writes carry the sha they read; a changed file is 409 and keeps its text", async () => {
  const dir = tree({ "doing/fixes/2026-01-01-1000-a.md": `${FRONT}## Plan\n\n- [ ] One\n` });
  const path = "task-plans/doing/fixes/2026-01-01-1000-a.md";
  const { call } = await serve(dir);
  const card = (await call(`/api/card?path=${encodeURIComponent(path)}`)).json;
  assert.equal(card.steps.length, 1);
  assert.equal((await call("/api/step", { path, sha: card.sha, n: 1, state: "done" })).status, 200);
  assert.match(read(dir, path), /- \[x\] One/);
  for (const [endpoint, body] of [
    ["/api/step", { n: 1, state: "open" }],
    ["/api/plan", { text: "Two" }],
    ["/api/edit", { summary: "S" }],
    ["/api/write", { content: `${FRONT}x\n` }],
  ]) {
    const r = await call(endpoint, { path, sha: card.sha, ...body });
    assert.equal(r.status, 409, endpoint);
  }
  assert.match(read(dir, path), /- \[x\] One\n$/);
  const fresh = (await call(`/api/card?path=${encodeURIComponent(path)}`)).json;
  assert.equal((await call("/api/plan", { path, sha: fresh.sha, text: "Two" })).status, 200);
  assert.match(read(dir, path), /- \[x\] One\n- \[ \] Two\n/);
});

test("POST /api/write refuses text that breaks the template, and saves text that keeps it", async () => {
  const dir = tree({ "doing/fixes/2026-01-01-1000-a.md": `${FRONT}Body.\n` });
  const path = "task-plans/doing/fixes/2026-01-01-1000-a.md";
  const { call } = await serve(dir);
  const { sha } = (await call(`/api/card?path=${encodeURIComponent(path)}`)).json;
  const broken = await call("/api/write", { path, sha, content: "---\nstatus: doing\n---\n" });
  assert.equal(broken.status, 422);
  assert.match(broken.json.error, /status is written inside the file/);
  assert.equal(read(dir, path), `${FRONT}Body.\n`);
  assert.equal((await call("/api/write", { path, sha, content: `${FRONT}New body.\n` })).status, 200);
  assert.equal(read(dir, path), `${FRONT}New body.\n`);
});

test("POST /api/new creates a card with a slug from the summary, and the notes endpoints add, drop and promote", async () => {
  const dir = tree({ "todo/notes.md": "# Notes\n\n- **[medium]** Try it on a phone. More.\n- Keep\n" });
  const { call } = await serve(dir);
  const made = await call("/api/new", { category: "features", summary: "Add a login page!", priority: "high", status: "todo", context: "Why it matters." });
  assert.equal(made.status, 200, made.text);
  assert.match(made.json.path, /^task-plans\/todo\/features\/\d{4}-\d{2}-\d{2}-\d{4}-add-a-login-page\.md$/);
  assert.match(read(dir, made.json.path), /created_by: 'tester'[\s\S]*## Context\n\nWhy it matters\./);
  assert.equal((await call("/api/new", { category: "nope", summary: "x" })).status, 400);

  assert.equal((await call("/api/notes/add", { text: "Third" })).status, 200);
  let notes = (await call("/api/board")).json.notes;
  assert.equal(notes.entries.length, 3);
  const promoted = await call("/api/notes/promote", { n: 1, sha: notes.sha, category: "fixes" });
  assert.equal(promoted.status, 200, promoted.text);
  assert.equal(stateOf(dir).find((e) => e.file === promoted.json.path.split("/").pop()).priority, "medium");
  assert.equal((await call("/api/notes/drop", { n: 1, sha: notes.sha })).status, 409, "the notes changed since that sha");
  notes = (await call("/api/board")).json.notes;
  assert.equal((await call("/api/notes/drop", { n: 1, sha: notes.sha })).status, 200);
  assert.equal(read(dir, "task-plans/todo/notes.md"), "# Notes\n\n- Third\n");
});

test("GET /api/stats and /api/check answer read-only, and a malformed body is 400", async () => {
  const dir = tree({ "done/fixes/2026-01-01-1000-a.md": FRONT });
  const { call, base } = await serve(dir);
  const stats = await call("/api/stats", undefined, "");
  assert.equal(stats.json.columns.done, 1);
  const check = await call("/api/check", undefined, "");
  assert.deepEqual(check.json.lines, ["task-plans/done/fixes/2026-01-01-1000-a.md: in done/ without a filled ## Outcome"]);
  const bad = await fetch(`${base}/api/move`, { method: "POST", headers: { "x-token": TOKEN }, body: "[1]" });
  assert.equal(bad.status, 400);
  assert.equal((await call("/api/nope")).status, 404);
});

// Starts board.mjs as a process and waits for the URL it prints.
const children = [];
after(() => children.forEach((child) => child.kill()));
function launch(args, cwd, config) {
  const env = { ...process.env, XDG_CONFIG_HOME: config ?? join(cwd, ".no-config") };
  const child = spawn(process.execPath, [BOARD, ...args], { cwd, env });
  children.push(child);
  return new Promise((done, fail) => {
    let out = "";
    let err = "";
    child.stderr.on("data", (chunk) => (err += chunk));
    child.stdout.on("data", (chunk) => {
      out += chunk;
      const m = /open {2}(http:\/\/127\.0\.0\.1:(\d+)\/#[0-9a-f]{32})/.exec(out);
      if (m) done({ url: m[1], port: Number(m[2]), out, err, child });
    });
    child.on("exit", (code) => fail(new Error(`exit ${code}\n${out}${err}`)));
  });
}

const repoIds = async (url) => (await (await fetch(new URL("/api/repos", url))).json()).repos.map((r) => r.id);

test("the started board prints the one URL that writes, from a folder with a space, and --help stays short", async () => {
  const dir = tree({}, "board test ");
  const { url } = await launch(["--port", "0", "--name", "Ann", "--wip", "3", "--no-scan"], join(dir, "task-plans", "todo"));
  const board = await (await fetch(new URL("/api/board", url))).json();
  assert.equal(board.by, "Ann");
  assert.equal(board.wip, 3);
  const help = spawnSync(process.execPath, [BOARD, "--help"], { encoding: "utf8" }).stdout;
  assert.ok(help.trim().split("\n").length <= 25);
  for (const args of [["--port", "x"], ["--wip", "0"], ["--nope"], ["--repo"], ["--repo", join(dir, "nowhere")]]) {
    assert.equal(spawnSync(process.execPath, [BOARD, ...args], { cwd: dir }).status, 2, args.join(" "));
  }
});

test("the board shows its sibling folders with a tree, every --repo, and the remembered ones", async () => {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), "board-scan-")));
  made.push(parent);
  const config = join(parent, ".config");
  const a = tree({}, "", { parent, name: "a" });
  tree({}, "", { parent, name: "b" });
  mkdirSync(join(parent, "c"));
  tree({}, "", { parent, name: ".hidden" });
  const away = tree({}, "board-away-");
  const old = tree({}, "board-old-", { skill: false });
  const { url, out } = await launch(["--port", "0"], a, config);
  assert.deepEqual(await repoIds(url), ["a", "b"], "the start first, then the siblings with a tree; no hidden folder");
  const { url: flagged } = await launch(["--port", "0", "--no-scan", "--repo", away], a, config);
  assert.deepEqual(await repoIds(flagged), ["a", away.split("/").pop()]);
  assert.match(out, /2 repositories:\n {2}a {2}/);

  const run = (args) => spawnSync(process.execPath, [BOARD, ...args], { cwd: a, env: { ...process.env, XDG_CONFIG_HOME: config }, encoding: "utf8" });
  assert.equal(run(["--add", join(old, "task-plans", "todo")]).status, 0, "a folder inside the repository names it");
  assert.equal(run(["--add", old]).stdout.trim(), `${old} is already in ${join(config, "task-plans", "repos")}`);
  assert.equal(run(["--add", join(parent, "c")]).status, 2);
  const gone = tree({}, "board-gone-");
  run(["--add", gone]);
  rmSync(gone, { recursive: true });
  const { url: remembered, out: said, err } = await launch(["--port", "0", "--no-scan"], a, config);
  assert.deepEqual(await repoIds(remembered), ["a", old.split("/").pop()]);
  assert.match(said, /read-only: it has no task-plans skill/);
  assert.match(err, /skipped .*board-gone-.* no task-plans\/ there/);
  assert.equal(run(["--remove", old]).status, 0);
  assert.equal(run(["--remove", old]).status, 1, "not remembered");
  assert.equal(readFileSync(join(config, "task-plans", "repos"), "utf8"), `${gone}\n`);
});

test("without --port a busy port falls through to the next one; a given busy port is an error", async () => {
  const dir = tree();
  const blocker = createServer();
  servers.push(blocker);
  // A board someone already runs on 8765 blocks it just as well; then there is nothing to hold.
  await new Promise((done) => blocker.once("error", done).listen(8765, "127.0.0.1", done));
  const { port } = await launch(["--no-scan"], dir);
  assert.ok(port > 8765 && port <= 8775, String(port));
  const taken = spawnSync(process.execPath, [BOARD, "--no-scan", "--port", "8765"], { cwd: dir, encoding: "utf8", timeout: 5000 });
  assert.equal(taken.status, 1);
  assert.match(taken.stderr, /Port 8765 is in use/);
});

// ------------------------------------------------------------------ the page's view model

const card = (status, slug, extra = {}) => ({ status, slug, file: `2026-01-01-1000-${slug}.md`, path: `task-plans/${status}/fixes/${slug}.md`, category: "fixes", summary: slug, ...extra });
const ui = (extra = {}) => ({ q: "", cats: new Set(), prios: new Set(), blocked: false, manual: new Map(), ...extra });
const col = (columns, key) => columns.find((c) => c.key === key);

test("the columns follow the flow, rails start closed, and done shows its newest few", () => {
  const data = {
    cards: [card("todo", "a"), ...["d1", "d2", "d3", "d4", "d5"].map((s) => card("done", s)), card("deferred", "z", { category: null })],
    notes: { entries: [{ n: 1, text: "note" }] },
  };
  const columns = view.layout(data, ui());
  assert.deepEqual(
    columns.map((c) => c.key),
    ["notes", "todo", "doing", "review", "done", "deferred"],
  );
  assert.deepEqual([col(columns, "notes").open, col(columns, "deferred").open], [false, false]);
  assert.deepEqual([col(columns, "done").items.length, col(columns, "done").hidden, col(columns, "done").folded], [3, 2, true]);
  assert.equal(col(columns, "todo").togglable, false, "todo is never folded, so its heading is no control");
  const opened = view.layout(data, ui({ manual: new Map([["done", true], ["deferred", true]]) }));
  assert.deepEqual([col(opened, "done").items.length, col(opened, "deferred").open], [5, true]);
});

test("a filter opens only the columns where it matched, and a category chip leaves cards without one alone", () => {
  const data = {
    cards: [card("todo", "login"), card("deferred", "later", { category: null }), card("todo", "docs", { category: "features" })],
    notes: { entries: [{ n: 1, text: "about login" }] },
  };
  const searched = view.layout(data, ui({ q: "login" }));
  assert.equal(col(searched, "notes").open, true);
  assert.equal(col(searched, "deferred").open, false);
  assert.deepEqual(col(searched, "todo").items.map((c) => c.slug), ["login"]);
  const chip = view.layout(data, ui({ cats: new Set(["features"]) }));
  assert.deepEqual(col(chip, "todo").items.map((c) => c.slug), ["docs"]);
  assert.equal(col(chip, "deferred").count, 1, "a chip is not about a card without a category");
  assert.equal(col(chip, "notes").count, 0, "a chip hides the notes; only a search reaches them");
  const manual = view.layout(data, ui({ q: "login", manual: new Map([["notes", false]]) }));
  assert.equal(col(manual, "notes").open, false, "the person's own click beats the filter");
});

test("priority and blocked filters, lanes, ages, targets and the drop position", () => {
  const cards = [card("todo", "a", { priority: "critical" }), card("todo", "b", { priority: "critical", blocked: "why" }), card("todo", "c"), card("todo", "d", { waitingOn: [{}] })];
  assert.deepEqual(cards.filter((c) => view.matches(c, ui({ prios: new Set(["none"]) }))).map((c) => c.slug), ["c", "d"]);
  assert.deepEqual(cards.filter((c) => view.matches(c, ui({ blocked: true }))).map((c) => c.slug), ["b", "d"]);
  assert.deepEqual(view.lanesOf(cards).map((l) => [l.key, l.cards.length]), [["critical", 2], ["none", 2]]);
  assert.equal(view.layout({ cards: [card("done", "x", { priority: "high" })] }, ui()).find((c) => c.key === "done").lanes, false);

  const now = new Date(2026, 0, 11, 12, 0);
  assert.equal(view.ageDays({ status: "doing", since: "2026-01-08 09:00" }, now), 3);
  assert.equal(view.ageDays({ status: "todo", created: "2026-01-01 09:00" }, now), 10, "todo counts from creation");
  assert.equal(view.ageDays({ status: "doing", created: "2026-01-01 09:00" }, now), null, "doing without a recorded move has no age");
  assert.deepEqual([view.ageText(0), view.ageText(5), view.ageText(30)], ["today", "5d", "4w"]);

  assert.deepEqual(view.targets("deferred"), ["todo"]);
  assert.deepEqual(view.targets("todo"), ["doing", "review", "done", "deferred"]);
  assert.ok(!view.targets("doing").includes("deferred"));

  const boxes = [{ path: "a", top: 0, height: 100 }, { path: "b", top: 100, height: 100 }];
  assert.deepEqual(view.dropAnchor(boxes, 40), { before: "a" });
  assert.deepEqual(view.dropAnchor(boxes, 160), { after: "b" });
  assert.deepEqual(view.dropAnchor([], 10), {});
});

test("the Markdown preview renders tables, lists and quotes, and escapes raw HTML when there is no window", () => {
  const html = markdown.render(
    view.stripFront(
      "---\nsummary: x\n---\n## Plan\n\n| area | owner |\n| --- | ---: |\n| core | a |\n\n1. one\n2. two\n\n> a **note**\n\n---\n\n```\n<script>\n```\n",
    ),
  );
  assert.doesNotMatch(html, /summary: x/);
  assert.match(html, /<h2>Plan<\/h2>/);
  assert.match(html, /<table>[\s\S]*<thead>[\s\S]*<th>area<\/th>[\s\S]*<th data-align="right">owner<\/th>[\s\S]*<td data-align="right">a<\/td>[\s\S]*<\/table>/);
  assert.match(html, /<div class=tablewrap><table>[\s\S]*<\/table>\n<\/div>/, "a table scrolls in its own box and stays a table");
  assert.match(html, /<ol>[\s\S]*<li>one<\/li>[\s\S]*<li>two<\/li>/);
  assert.match(html, /<blockquote>[\s\S]*<p>a <strong>note<\/strong>/);
  assert.match(html, /<hr>/);
  assert.match(html, /<pre><code>&lt;script&gt;\n<\/code><\/pre>/);
});

test("the preview escapes raw HTML, ticks task markers, opens only http(s) links and shows a relative link as a path", () => {
  const html = markdown.render(
    "- [x] Done <b>\n- [ ] open\n- [ ] a [GitHub](https://example.com) task and [file](../a.md) and [bad](javascript:alert(1))\n\n<details><summary>more<\/summary>hidden<\/details>\n\n![sheet](./img/x.png)\n",
  );
  assert.match(html, /<li>☑ Done &lt;b&gt;<\/li>/);
  assert.match(html, /<li>☐ open<\/li>/);
  assert.match(html, /<li>☐ a <a href="https:\/\/example\.com" target="_blank" rel="noopener noreferrer">GitHub<\/a>/);
  assert.match(html, /<span class="linktext">file<\/span> <code class="path">\.\.\/a\.md<\/code>/);
  assert.match(html, /&lt;details&gt;&lt;summary&gt;more/);
  assert.match(html, /<span class=image>sheet <code class=path>\.\/img\/x\.png<\/code><\/span>/);
  assert.doesNotMatch(html, /href="javascript|<img|<details/, "no script link, no image the board cannot serve");
  const odd = markdown.render("[a](http:evil) [b](//evil.example/x) [c](#top)");
  assert.doesNotMatch(odd, /<a /, "only an address with // after http(s): is followed");
  assert.match(odd, /<code class="path">http:evil<\/code>[\s\S]*<code class="path">\/\/evil\.example\/x<\/code>[\s\S]*<code class="path">#top<\/code>/);
});

test("an inline render makes no block elements, for a note or a Plan item", () => {
  const html = markdown.renderInline("a [low] note: fix the [login](https://example.com) page **now**");
  assert.equal(html, `a [low] note: fix the <a href="https://example.com" target="_blank" rel="noopener noreferrer">login</a> page <strong>now</strong>`);
  assert.doesNotMatch(html, /<\/?p>/);
  // plans.mjs strips the "- [ ]" of a Plan step before the board sees the text, so a box that
  // survives into an inline render is a thing the note means, not a task marker.
  assert.equal(markdown.renderInline("write \`- [ ] item\` at the top"), "write <code>- [ ] item</code> at the top");
});

test("the view across repositories shows doing and review, one lane per repository, and filters like the board", () => {
  const repos = [
    { id: "one", cards: [card("doing", "a"), card("review", "b", { blocked: "why" })] },
    { id: "two", cards: [card("doing", "c")] },
  ];
  const columns = view.overview(repos, ui());
  assert.deepEqual(columns.map((c) => c.key), ["doing", "review"]);
  assert.deepEqual(col(columns, "doing").items.map((c) => [c.repo, c.slug]), [["one", "a"], ["two", "c"]]);
  assert.deepEqual(view.lanesOf(col(columns, "doing").items, "repo").map((l) => l.key), ["one", "two"]);
  assert.deepEqual(view.overview(repos, ui({ blocked: true })).map((c) => c.count), [0, 1]);
  assert.equal(view.repoLabel({ id: "one", writable: true, counts: { doing: 2, review: 1, blocked: 0 } }), "one · 2 doing · 1 review");
  assert.equal(view.repoLabel({ id: "old", writable: false, counts: { doing: 0, review: 0, blocked: 1 } }), "old · 0 doing · 0 review · 1 blocked · read-only");
  assert.equal(view.repoLabel({ id: "broken", writable: true }), "broken · unreadable");
});
