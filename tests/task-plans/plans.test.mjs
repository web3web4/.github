// Black-box tests for skills/task-plans/scripts/plans.mjs. Run: node --test tests/task-plans/plans.test.mjs
// The script runs as a child process inside temporary task-plans/ trees. Not shipped to consumers.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../../skills/task-plans/scripts/plans.mjs", import.meta.url));
const SKILL = fileURLToPath(new URL("../../skills/task-plans/SKILL.md", import.meta.url));
const FRONT = "---\ncreated: 2026-01-01 10:00\n---\n\n";
const OUTCOME = "\n---\n\n## Outcome\n\nDone.\n";
const made = [];
after(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

// The script records the harness's session id, so the one running the tests must not reach it.
const SESSION_VARIABLES = ["COPILOT_AGENT_SESSION_ID", "CLAUDE_CODE_SESSION_ID", "CODEX_THREAD_ID"];
for (const name of SESSION_VARIABLES) delete process.env[name];

function tempDir(prefix) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  made.push(dir);
  return dir;
}

function repo(files = {}) {
  const root = tempDir("plans-test-");
  for (const status of ["todo", "doing", "review", "done"]) {
    for (const category of ["features", "fixes"]) mkdirSync(join(root, "task-plans", status, category), { recursive: true });
  }
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, "task-plans", path, ".."), { recursive: true });
    writeFileSync(join(root, "task-plans", path), text);
  }
  return root;
}

function run(cwd, ...args) {
  const options = typeof args[args.length - 1] === "object" ? args.pop() : {};
  const result = spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: "utf8", input: options.input, env: { ...process.env, ...options.env } });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

const session = (id) => ({ env: { COPILOT_AGENT_SESSION_ID: id } });

function create(root, category, slug, ...extra) {
  return run(root, "new", category, slug, "--summary", "S", "--by", "M", ...extra);
}

const stateDir = (root) => join(root, "task-plans", "card-data");
const stateFile = (root, card) => join(stateDir(root), `${card.replace(/\.md$/, "")}.json`);
const state = (root) =>
  existsSync(stateDir(root))
    ? readdirSync(stateDir(root))
        .filter((name) => name.endsWith(".json"))
        .sort()
        .map((name) => ({ file: name.replace(/\.json$/, ".md"), ...JSON.parse(readFileSync(join(stateDir(root), name), "utf8")) }))
    : [];
const entry = (root, slug) => state(root).find((e) => e.file.endsWith(`-${slug}.md`));
function writeState(root, entries) {
  rmSync(stateDir(root), { recursive: true, force: true });
  mkdirSync(stateDir(root), { recursive: true });
  for (const { file, ...rest } of entries) writeFileSync(stateFile(root, file), `${JSON.stringify(rest, null, 2)}\n`);
}
const lines = (out) => out.trim().split("\n");

test("list shows todo, doing and review by default, each in board order, with a summary from frontmatter, title or Context", () => {
  const root = repo({
    "doing/features/2026-01-01-1000-older.md": `${FRONT}# Older task\n`,
    "doing/fixes/2026-02-01-0900-newer.md": "---\ncreated: x\nsummary: 'It''s the newer one'\n---\n",
    "done/fixes/2026-03-01-0900-finished.md": `${FRONT}## Context\n\nFirst line\ncontinues here. Second sentence.\n`,
  });
  const { code, out } = run(join(root, "task-plans", "doing"));
  assert.equal(code, 0);
  assert.deepEqual(lines(out), [
    "task-plans/todo/  (none)",
    "task-plans/doing/features/2026-01-01-1000-older.md  Older task",
    "task-plans/doing/fixes/2026-02-01-0900-newer.md  It's the newer one",
    "task-plans/review/  (none)",
  ]);
  assert.equal(run(root, "done").out.trim(), "task-plans/done/fixes/2026-03-01-0900-finished.md  First line continues here.");
  assert.equal(lines(run(root, "doing", "-n", "1").out).length, 1);
  assert.equal(run(root, "list", "archived").code, 2);
});

test("a column is ordered by priority, then the order a person set, then oldest first; done by when it finished", () => {
  const root = repo({
    "todo/fixes/2026-01-01-1000-a.md": FRONT,
    "todo/fixes/2026-01-02-1000-b.md": FRONT,
    "todo/fixes/2026-01-03-1000-c.md": FRONT,
    "todo/fixes/2026-01-04-1000-d.md": FRONT,
    "done/fixes/2026-01-01-1000-old.md": FRONT + OUTCOME,
    "done/fixes/2026-01-02-1000-new.md": FRONT + OUTCOME,
  });
  writeState(root, [
    { file: "2026-01-02-1000-b.md", priority: "high", rank: 2000 },
    { file: "2026-01-03-1000-c.md", priority: "high", rank: 1000 },
    { file: "2026-01-04-1000-d.md", priority: "critical" },
    { file: "2026-01-01-1000-old.md", moves: [{ at: "2026-03-01 10:00", to: "done" }] },
  ]);
  const slugs = (out) => lines(out).map((l) => /-(\w)\.md/.exec(l)?.[1] ?? /-(old|new)\.md/.exec(l)?.[1]);
  assert.deepEqual(slugs(run(root, "todo").out), ["d", "c", "b", "a"]);
  assert.match(run(root, "todo").out, /-d\.md  \[critical\]  S|-d\.md  \[critical\]/);
  assert.deepEqual(slugs(run(root, "done").out), ["old", "new"], "the card that finished last comes first");
});

test("new writes the template into doing/, or todo/ with --todo, records the move, and the result passes check", () => {
  const root = repo();
  const { code, out } = run(root, "new", "features", "add-login", "--summary", "Add login: OAuth's first step", "--by", "Model 1", "--priority", "high", "--context", "Users cannot sign in.");
  assert.equal(code, 0);
  const path = out.trim();
  assert.match(path, /^task-plans\/doing\/features\/\d{4}-\d{2}-\d{2}-\d{4}-add-login\.md$/);
  const text = readFileSync(join(root, path), "utf8");
  assert.match(text, /^summary: "Add login: OAuth's first step"$/m);
  assert.match(text, /^## Context\n\nUsers cannot sign in\.$/m);
  const e = entry(root, "add-login");
  assert.equal(e.priority, "high");
  assert.equal(e.owner, "Model 1", "a card created in doing/ is held by its author");
  assert.deepEqual(Object.keys(e.moves[0]), ["at", "to", "by"]);
  assert.equal(run(root, "check").code, 0);
  assert.match(create(root, "fixes", "later-work", "--todo").out, /^task-plans\/todo\/fixes\//);
  assert.equal(entry(root, "later-work").owner, undefined);
});

test("the skill an agent loads stays small, and the file it points to ships with it", () => {
  const skill = readFileSync(SKILL, "utf8");
  const description = /^description: (.*)$/m.exec(skill)[1];
  assert.ok(description.length <= 400, `description is ${description.length} characters; every session pays for it`);
  assert.ok(skill.split("\n").length <= 110, "SKILL.md is read in full by every agent that touches a task: move rules for one case into a file it points to");
  assert.ok(existsSync(join(SKILL, "..", "autonomous.md")));
  assert.ok(skill.includes(".agents/skills/task-plans/autonomous.md"));
  const root = repo();
  const written = readFileSync(join(root, create(root, "fixes", "same-template").out.trim()), "utf8");
  for (const heading of written.match(/^## .*$/gm)) assert.ok(skill.includes(heading), `SKILL.md "Artifact shape" does not name ${heading}`);
  for (const field of ["created", "created_by", "summary", "issue", "pr"]) assert.ok(skill.includes(field), `SKILL.md does not name ${field}`);
});

test("new refuses a task already open in todo, doing or review, but allows a slug only in done/ or deferred/", () => {
  const root = repo({
    "review/fixes/2025-01-01-1000-add-login.md": FRONT + OUTCOME,
    "done/fixes/2025-01-01-1000-flicker.md": FRONT + OUTCOME,
    "todo/deferred/2025-01-01-1000-parked.md": FRONT,
  });
  const open = create(root, "features", "add-login");
  assert.equal(open.code, 1);
  assert.match(open.err, /already open: task-plans\/review\/fixes\/2025-01-01-1000-add-login\.md/);
  assert.equal(create(root, "fixes", "flicker").code, 0);
  assert.equal(create(root, "fixes", "parked").code, 0);
});

test("new refuses an unknown category, a bad slug, bad options and a file that exists", () => {
  const root = repo();
  const unknown = create(root, "drafting", "x");
  assert.equal(unknown.code, 2);
  assert.match(unknown.err, /Categories here: features, fixes/);
  assert.equal(create(root, "features", "Bad_Slug").code, 2);
  assert.equal(create(root, "features", "ok", "--priority", "P9").code, 2);
  assert.equal(run(root, "new", "features", "ok", "--by", "M").code, 2);
  assert.equal(run(root, "new", "features", "ok", "--summary", "S").code, 2);
  assert.deepEqual(readdirSync(join(root, "task-plans", "doing", "features")), []);

  const first = create(root, "fixes", "same-minute").out.trim();
  renameSync(join(root, first), join(root, first.replace("/doing/", "/done/")));
  writeFileSync(join(root, first), "");
  const clash = create(root, "fixes", "same-minute");
  assert.ok(clash.code === 1 && !clash.err.includes("    at "), clash.err);
});

test("an artifact is named by a path, a file name, or the slug of one not yet done", () => {
  const root = repo({
    "doing/features/2026-01-01-1000-one.md": FRONT,
    "done/fixes/2025-01-01-1000-one.md": FRONT + OUTCOME,
    "todo/fixes/2026-01-01-1100-two.md": FRONT,
    "todo/features/2026-01-01-1200-two.md": FRONT,
  });
  const slugOf = (...args) => JSON.parse(run(root, "show", ...args).out).path;
  assert.equal(slugOf("one"), "task-plans/doing/features/2026-01-01-1000-one.md", "done/ does not compete for a slug");
  assert.equal(slugOf("2025-01-01-1000-one.md"), "task-plans/done/fixes/2025-01-01-1000-one.md");
  assert.equal(JSON.parse(run(join(root, "task-plans"), "show", "doing/features/2026-01-01-1000-one.md").out).slug, "one");
  const ambiguous = run(root, "show", "two");
  assert.equal(ambiguous.code, 2);
  assert.match(ambiguous.err, /names 2 artifacts/);
  assert.equal(run(root, "show", "nope").code, 2);
  assert.equal(run(root, "show").code, 2);
});

test("list --json and show print the fields with the card data, and show adds steps, content and sha", () => {
  const root = repo({
    "doing/features/2026-01-01-1000-one.md": "---\ncreated: 2026-01-01 10:00\nsummary: One\nissue: 7\n---\n\n## Context\n\nWhy.\n\n## Plan\n\n- [x] First\n- [ ] Second\n",
  });
  writeState(root, [{ file: "2026-01-01-1000-one.md", priority: "medium", owner: "Ann", moves: [{ at: "2026-01-02 09:00", from: "todo", to: "doing" }] }]);
  const rows = JSON.parse(run(root, "list", "doing", "--json").out);
  assert.equal(run(root, "list", "todo", "--json").out.trim(), "[]", "an empty folder is still valid JSON");
  const { sha, ...rest } = rows[0];
  assert.match(sha, /^[0-9a-f]{64}$/);
  assert.deepEqual(rest, {
    status: "doing",
    category: "features",
    file: "2026-01-01-1000-one.md",
    path: "task-plans/doing/features/2026-01-01-1000-one.md",
    slug: "one",
    created: "2026-01-01 10:00",
    createdBy: null,
    summary: "One",
    issue: "7",
    pr: null,
    stepsDone: 1,
    stepsTotal: 2,
    priority: "medium",
    rank: null,
    owner: "Ann",
    ownerSession: null,
    reviewer: null,
    reviewerSession: null,
    blocked: null,
    depends: [],
    moves: [{ at: "2026-01-02 09:00", from: "todo", to: "doing" }],
    since: "2026-01-02 09:00",
    waitingOn: [],
  });
  const shown = JSON.parse(run(root, "show", "one").out);
  assert.equal(shown.sha, sha);
  assert.ok(shown.content.includes("## Plan"));
  assert.deepEqual(
    shown.steps.map((s) => [s.n, s.done, s.text]),
    [
      [1, true, "First"],
      [2, false, "Second"],
    ],
  );
});

test("move into review/ or done/ is refused until ## Outcome is filled, and nothing moves", () => {
  const root = repo({ "doing/fixes/2026-01-01-1000-work.md": `${FRONT}## Plan\n\n- [x] Item\n\n---\n\n## Outcome\n\n[What was done]\n` });
  const file = "task-plans/doing/fixes/2026-01-01-1000-work.md";
  for (const status of ["review", "done"]) {
    const refused = run(root, "move", file, status);
    assert.equal(refused.code, 1);
    assert.match(refused.err, new RegExp(`no filled ## Outcome.*${status}/; nothing was moved`));
    assert.ok(existsSync(join(root, file)));
  }
  writeFileSync(join(root, file), readFileSync(join(root, file), "utf8").replace("[What was done]", "Fixed the bug."));
  const moved = run(root, "move", "work", "review", "--by", "Model A");
  assert.equal(moved.code, 0, moved.err);
  assert.equal(moved.out.trim(), `${file} -> task-plans/review/fixes/2026-01-01-1000-work.md`);
  assert.equal(run(root, "move", "work", "done", "--by", "Reviewer B").code, 0);
  assert.deepEqual(
    entry(root, "work").moves.map((m) => [m.from, m.to, m.by]),
    [
      ["doing", "review", "Model A"],
      ["review", "done", "Reviewer B"],
    ],
  );
  assert.equal(run(root, "check").out.trim(), "OK  1 artifact(s)");
});

test("check reports review/ and done/ without an Outcome, and each other kind of problem", () => {
  const root = repo({
    "todo/notes.md": "# Notes\n",
    "todo/stray.md": FRONT,
    "todo/fixes/2026-01-01-0900-twice.md": FRONT,
    "doing/features/Bad Name.md": FRONT,
    "doing/features/2026-01-01-1000-no-front.md": "# Title\n",
    "doing/features/2026-01-01-1100-no-created.md": "---\nissue:\n---\n",
    "doing/fixes/2026-01-01-1200-status-line.md": `${FRONT}**Status**: Doing\n`,
    "doing/fixes/2026-01-01-1300-status-field.md": "---\ncreated: x\nstatus: doing\n---",
    "review/fixes/2026-01-02-0900-twice.md": FRONT + OUTCOME,
    "review/features/2026-01-01-1350-review-empty.md": `${FRONT}## Outcome\n\n[What was done]\n`,
    "done/features/2026-01-01-1400-no-outcome.md": `${FRONT}## Context\n\nC\n`,
    "done/features/2026-01-01-1200-status-line.md": `${FRONT}## Outcome\n\nDone.\n`,
    "done/fixes/2026-01-01-1600-good.md": `${FRONT}## Outcome\n\nShipped, see [the PR](https://example.com).\n\n### Review\n\nAccepted.\n`,
  });
  const { code, out } = run(root, "check");
  assert.equal(code, 1);
  const expected = [
    "task-plans/todo/stray.md: not inside a category folder",
    "task-plans/doing/features/Bad Name.md: file name is not",
    "task-plans/doing/features/2026-01-01-1000-no-front.md: no frontmatter block",
    "task-plans/doing/features/2026-01-01-1100-no-created.md: frontmatter has no created: date",
    "task-plans/doing/fixes/2026-01-01-1200-status-line.md: status is written inside the file",
    "task-plans/doing/fixes/2026-01-01-1300-status-field.md: status is written inside the file",
    "task-plans/review/features/2026-01-01-1350-review-empty.md: in review/ without a filled ## Outcome",
    "task-plans/done/features/2026-01-01-1400-no-outcome.md: in done/ without a filled ## Outcome",
    "task-plans/doing/fixes/2026-01-01-1200-status-line.md: the same file is in 2 folders",
    'task-plans/todo/fixes/2026-01-01-0900-twice.md: "twice" is open 2 times',
    'task-plans/review/fixes/2026-01-02-0900-twice.md: "twice" is open 2 times',
  ];
  for (const line of expected) assert.ok(out.includes(line), `missing: ${line}\n${out}`);
  assert.ok(!/notes\.md|-good\.md/.test(out), out);
  assert.match(out, /12 problem\(s\) in 11 artifact\(s\)\n$/);
});

test("check reports a data file that holds a bad value or names no artifact", () => {
  const root = repo({ "todo/fixes/2026-01-01-1000-real.md": FRONT });
  writeState(root, [
    { file: "2026-01-01-1000-real.md", priority: "urgent", rank: -1, depends: ["2026-01-01-0000-gone.md"], colour: "red" },
    { file: "2026-01-01-0900-deleted.md", priority: "high" },
  ]);
  const { code, out } = run(root, "check");
  assert.equal(code, 1);
  for (const text of [
    'card-data/2026-01-01-1000-real.json: unknown field "colour"',
    "card-data/2026-01-01-1000-real.json: priority must be one of critical, high, medium, low",
    "card-data/2026-01-01-1000-real.json: rank must be a positive whole number",
    "depends on 2026-01-01-0000-gone.md, which is not an artifact",
    "2026-01-01-0900-deleted.md is not an artifact; delete this file or restore the artifact",
  ]) {
    assert.ok(out.includes(text), `missing: ${text}\n${out}`);
  }
  const mine = run(root, "check", "real");
  assert.match(mine.out, /depends on 2026-01-01-0000-gone\.md/, "check CARD shows the state lines about that card");
});

test("a single board.json is reported and blocks writes, so its owners and priorities are never silently lost", () => {
  const root = repo({ "todo/fixes/2026-01-01-1000-a.md": FRONT });
  const single = join(root, "task-plans", "board.json");
  writeFileSync(single, '{ "2026-01-01-1000-a.md": { "priority": "high" } }\n');
  assert.match(run(root, "check").out, /board\.json: card data is one file per card/);
  const { code, err } = run(root, "next", "--by", "W", "--claim");
  assert.equal(code, 1);
  assert.match(err, /Nothing was written/);
  assert.ok(existsSync(join(root, "task-plans/todo/fixes/2026-01-01-1000-a.md")));
  assert.equal(existsSync(stateDir(root)), false);
});

test("set writes priority, owner, blocked and depends to the card's data file; an empty value clears; the artifact is untouched", () => {
  const root = repo({ "todo/fixes/2026-01-01-1000-a.md": FRONT, "todo/fixes/2026-01-01-1100-b.md": FRONT });
  const before = readFileSync(join(root, "task-plans/todo/fixes/2026-01-01-1000-a.md"), "utf8");
  const { code, out } = run(root, "set", "a", "--priority", "critical", "--owner", "Ann", "--blocked", "needs a decision", "--depends", "b");
  assert.equal(code, 0, out);
  assert.deepEqual(entry(root, "a"), { file: "2026-01-01-1000-a.md", priority: "critical", owner: "Ann", blocked: "needs a decision", depends: ["2026-01-01-1100-b.md"] });
  assert.ok(existsSync(join(stateDir(root), "README.md")), "the folder says what it holds");
  assert.equal(readFileSync(join(root, "task-plans/todo/fixes/2026-01-01-1000-a.md"), "utf8"), before);
  assert.match(run(root, "list", "todo").out, /-a\.md {2}\[critical\] \[blocked\] \[waiting\] @Ann$/m);
  assert.equal(run(root, "set", "a", "--blocked", "", "--depends", "", "--priority", "none", "--owner", "").code, 0);
  assert.equal(entry(root, "a"), undefined, "an entry with nothing left in it is removed");
  assert.equal(run(root, "set", "a", "--depends", "a").code, 2, "a card cannot wait on itself");
  assert.equal(run(root, "set", "a", "--depends", "nope").code, 2);
  assert.equal(run(root, "set", "a", "--priority", "urgent").code, 2);
  assert.equal(run(root, "set", "a").code, 2);
});

test("order places a card before or after another, adopting its priority, and renumbers only when it must", () => {
  const root = repo({
    "todo/fixes/2026-01-01-1000-a.md": FRONT,
    "todo/fixes/2026-01-01-1100-b.md": FRONT,
    "todo/fixes/2026-01-01-1200-c.md": FRONT,
    "doing/fixes/2026-01-01-1300-d.md": FRONT,
    "done/fixes/2026-01-01-1400-e.md": FRONT + OUTCOME,
  });
  const order = () => lines(run(root, "todo").out).map((l) => /-(\w)\.md/.exec(l)[1]);
  assert.equal(run(root, "order", "c", "--top").code, 0);
  assert.deepEqual(order(), ["c", "a", "b"]);
  assert.deepEqual(state(root).map((e) => [e.file.slice(-4, -3), e.rank]), [["a", 2000], ["b", 3000], ["c", 1000]]);
  assert.equal(run(root, "order", "b", "--before", "a").code, 0);
  assert.deepEqual(order(), ["c", "b", "a"]);
  assert.equal(entry(root, "b").rank, 1500, "one line changes when there is room between the neighbours");
  run(root, "set", "a", "--priority", "high");
  assert.equal(run(root, "order", "c", "--after", "a").code, 0);
  assert.equal(entry(root, "c").priority, "high", "a card placed next to another takes its priority");
  assert.deepEqual(order(), ["a", "c", "b"]);
  assert.equal(run(root, "order", "b", "--bottom").out.trim(), "task-plans/todo/fixes/2026-01-01-1100-b.md  3 of 3");
  assert.equal(run(root, "order", "a", "--before", "d").code, 2, "the other card must be in the same column");
  assert.equal(run(root, "order", "2026-01-01-1400-e.md", "--top").code, 1, "done/ has no manual order");
  assert.equal(run(root, "order", "a").code, 2);
  assert.equal(run(root, "order", "a", "--top", "--bottom").code, 2);
});

test("move records the move, makes the mover the owner of doing work, and drops the old column's rank", () => {
  const root = repo({ "todo/fixes/2026-01-01-1000-a.md": FRONT, "todo/fixes/2026-01-01-1100-b.md": FRONT, "doing/fixes/2026-01-01-1200-c.md": FRONT });
  run(root, "order", "a", "--top");
  assert.equal(run(root, "move", "a", "doing", "--by", "Model A", "--before", "c").code, 2, "--before belongs to order, not move");
  assert.equal(run(root, "move", "a", "doing", "--by", "Model A").code, 0);
  const e = entry(root, "a");
  assert.equal(e.owner, "Model A");
  assert.equal(e.rank, undefined);
  assert.deepEqual([e.moves.at(-1).from, e.moves.at(-1).to, e.moves.at(-1).by], ["todo", "doing", "Model A"]);
  assert.match(e.moves.at(-1).at, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  assert.equal(run(root, "move", "a", "doing").out.trim(), "task-plans/doing/fixes/2026-01-01-1000-a.md is already there, held by Model A.");
});

test("deferred/ takes only todo/ work, and a deferred card returns to the category it came from", () => {
  const root = repo({ "todo/features/2026-01-01-1000-later.md": FRONT, "doing/fixes/2026-01-01-1100-busy.md": FRONT });
  assert.equal(run(root, "move", "busy", "deferred").code, 2);
  assert.equal(run(root, "move", "later", "deferred", "--category", "fixes").code, 2);
  assert.equal(run(root, "move", "later", "deferred").code, 0);
  assert.doesNotMatch(run(root).out, /later/, "the default list skips deferred");
  assert.equal(run(root, "list", "deferred").out.trim(), "task-plans/todo/deferred/2026-01-01-1000-later.md");
  assert.equal(run(root, "move", "later", "todo").out.trim(), "task-plans/todo/deferred/2026-01-01-1000-later.md -> task-plans/todo/features/2026-01-01-1000-later.md");
  mkdirSync(join(root, "task-plans", "todo", "deferred"), { recursive: true });
  writeFileSync(join(root, "task-plans", "todo", "deferred", "2026-01-01-1200-hand.md"), FRONT);
  assert.equal(run(root, "move", "hand", "todo").code, 2, "moved there by hand, it has no recorded category");
  assert.equal(run(root, "move", "hand", "todo", "--category", "fixes").code, 0);
});

test("move reports the stale paths it creates; the move stands", () => {
  const root = repo({ "doing/fixes/2026-01-01-1000-move.md": `${FRONT}## Plan\n\n- [ ] Item\n${OUTCOME}` });
  mkdirSync(join(root, "docs"));
  writeFileSync(join(root, "docs", "notes.md"), "See task-plans/doing/fixes/2026-01-01-1000-move.md.\n");
  const { code, out } = run(root, "move", "move", "review");
  assert.equal(code, 1);
  assert.match(out, /-> task-plans\/review\/fixes\/2026-01-01-1000-move\.md/);
  assert.match(out, /docs\/notes\.md:1: names doing\/fixes\/2026-01-01-1000-move\.md; the artifact is now task-plans\/review\/fixes/);
  assert.ok(existsSync(join(root, "task-plans/review/fixes/2026-01-01-1000-move.md")));
  writeFileSync(join(root, "docs", "notes.md"), "See task-plans/review/fixes/2026-01-01-1000-move.md.\n");
  assert.equal(run(root, "check").out.trim(), "OK  1 artifact(s)");
  assert.equal(run(root, "move", "move", "archived").code, 2);
  assert.equal(run(root, "move", "move", "done", "--category", "Bad Name").code, 2);
});

test("next is the first todo card in board order that is neither blocked nor waiting", () => {
  const root = repo({
    "todo/fixes/2026-01-01-1000-a.md": FRONT,
    "todo/features/2026-01-01-1100-b.md": FRONT,
    "todo/fixes/2026-01-01-1200-c.md": FRONT,
    "doing/fixes/2026-01-01-1300-d.md": FRONT,
  });
  run(root, "set", "c", "--priority", "critical", "--depends", "d");
  run(root, "set", "a", "--blocked", "waiting for the user");
  assert.match(run(root, "next").out, /-b\.md/);
  assert.match(run(root, "next", "--category", "fixes").err, /Nothing in todo\/ is ready: 1 blocked, 1 waiting on another card\./);
  assert.equal(run(root, "next", "--category", "fixes").code, 1);
  assert.equal(JSON.parse(run(root, "next", "--json").out).slug, "b");
  writeFileSync(join(root, "task-plans/doing/fixes/2026-01-01-1300-d.md"), FRONT + OUTCOME);
  run(root, "move", "d", "done");
  assert.match(run(root, "next").out, /-c\.md {2}\[critical\]/, "a dependency in done/ no longer holds the card");
});

test("a card returned from review or reopened keeps its owner, and leaving review clears the reviewer", () => {
  const root = repo({ "todo/fixes/2026-01-01-1000-a.md": FRONT + OUTCOME });
  run(root, "move", "a", "doing", "--by", "Worker");
  run(root, "move", "a", "review", "--by", "Worker");
  run(root, "set", "a", "--reviewer", "Reviewer");
  assert.equal(run(root, "move", "a", "doing", "--by", "Reviewer").code, 0);
  assert.equal(entry(root, "a").owner, "Worker", "the author continues the returned work");
  assert.equal(entry(root, "a").reviewer, undefined);
  run(root, "move", "a", "done", "--by", "Reviewer");
  run(root, "move", "2026-01-01-1000-a.md", "doing", "--by", "Someone");
  assert.equal(entry(root, "a").owner, "Worker");
});

test("next takes the top of todo/; --resume also offers the card held under that name by another session", () => {
  const root = repo({
    "todo/fixes/2026-01-01-1000-a.md": FRONT,
    "todo/fixes/2026-01-01-1100-b.md": FRONT,
    "doing/fixes/2026-01-01-1200-mine.md": FRONT,
    "doing/fixes/2026-01-01-1300-theirs.md": FRONT,
  });
  writeState(root, [
    { file: "2026-01-01-1200-mine.md", owner: "W1", blocked: "a question" },
    { file: "2026-01-01-1300-theirs.md", owner: "W2" },
  ]);
  assert.equal(run(root, "next", "--claim").code, 2, "--claim needs --by");
  assert.equal(run(root, "next", "--resume").code, 2, "--resume needs --by");
  assert.match(run(root, "next", "--by", "W1", "--resume").out, /-a\.md/, "a blocked card of mine is not resumed");
  run(root, "set", "mine", "--blocked", "");
  assert.match(run(root, "next", "--by", "W1").out, /-a\.md/, "another session under the same name may be on the held card");
  const resumed = run(root, "next", "--by", "W1", "--claim", "--resume");
  assert.match(resumed.out, /^task-plans\/doing\/fixes\/2026-01-01-1200-mine\.md {2}@W1\nresume: /);
  assert.ok(existsSync(join(root, "task-plans/todo/fixes/2026-01-01-1000-a.md")), "resuming claims nothing new");
  const claimed = JSON.parse(run(root, "next", "--by", "W3", "--claim", "--resume", "--json").out);
  assert.deepEqual([claimed.action, claimed.status, claimed.slug, claimed.owner], ["claimed", "doing", "a", "W3"]);
  assert.equal(entry(root, "a").moves.at(-1).by, "W3");
  assert.equal(JSON.parse(run(root, "next", "--json").out).slug, "b");
});

test("a session gets its own held card back; another session takes it over only with --resume", () => {
  const root = repo({
    "todo/fixes/2026-01-01-1000-a.md": FRONT,
    "todo/fixes/2026-01-01-1100-b.md": FRONT,
    "todo/fixes/2026-01-01-1200-c.md": FRONT,
  });
  const claim = (id, ...extra) => JSON.parse(run(root, "next", "--by", "model", "--claim", "--json", ...extra, session(id)).out);
  assert.equal(claim("one").slug, "a");
  assert.equal(entry(root, "a").ownerSession, "one");
  assert.deepEqual([claim("one").slug, claim("one").action], ["a", "resume"]);
  assert.deepEqual([claim("two").slug, claim("two").action], ["b", "resume"], "the same name is not the same worker");
  const taken = claim("three", "--resume");
  assert.deepEqual([taken.slug, taken.action, taken.ownerSession], ["a", "resume", "three"]);
  assert.equal(entry(root, "a").ownerSession, "three", "a takeover rebinds the card");
  assert.equal(claim("one").slug, "c", "the session that lost the card does not get it back");

  run(root, "set", "a", "--owner", "Ann");
  assert.equal(entry(root, "a").ownerSession, undefined, "a session id goes with the name it was recorded for");
});

test("review compares session ids, so a new --by does not make your own work reviewable", () => {
  const root = repo({ "todo/fixes/2026-01-01-1000-a.md": FRONT + OUTCOME });
  run(root, "move", "a", "doing", "--by", "model", session("author"));
  run(root, "move", "a", "review", "--by", "model", session("author"));
  assert.equal(run(root, "next", "review", "--by", "somebody-else", session("author")).code, 1);
  const nested = { env: { COPILOT_AGENT_SESSION_ID: "author", CLAUDE_CODE_SESSION_ID: "child" } };
  assert.equal(run(root, "next", "review", "--by", "model", nested).code, 0, "an agent started from the author's shell is another session");
  assert.match(run(root, "next", "review", "--by", "model", "--claim", session("other")).out, /claimed: you review it/);
  assert.equal(entry(root, "a").reviewerSession, "other");
  assert.match(run(root, "next", "review", "--by", "model", session("other")).out, /resume: you are reviewing it/);
  run(root, "set", "a", "--blocked", "a question");
  assert.equal(run(root, "next", "review", "--by", "model", session("other")).code, 1, "a blocked card is not offered again");
  assert.equal(run(root, "next", "review", "--by", "model", "--resume", session("author")).code, 1, "not even as a takeover");
});

test("next review gives a reviewer the top card someone else wrote, and claims it", () => {
  const root = repo({
    "review/fixes/2026-01-01-1000-own.md": FRONT + OUTCOME,
    "review/fixes/2026-01-01-1100-other.md": FRONT + OUTCOME,
    "review/fixes/2026-01-01-1200-taken.md": FRONT + OUTCOME,
  });
  writeState(root, [
    { file: "2026-01-01-1000-own.md", owner: "R1" },
    { file: "2026-01-01-1100-other.md", owner: "W1" },
    { file: "2026-01-01-1200-taken.md", owner: "W1", reviewer: "R2" },
  ]);
  assert.equal(run(root, "next", "review").code, 2, "a reviewer must say who it is");
  assert.match(run(root, "next", "review", "--by", "R1").out, /-other\.md/, "never your own work, never one another reviewer holds");
  assert.match(run(root, "next", "review", "--by", "R1", "--claim").out, /claimed: you review it/);
  assert.equal(entry(root, "other").reviewer, "R1");
  assert.match(run(root, "next", "review", "--by", "R1", "--resume").out, /-other\.md[\s\S]*resume: you are reviewing it/);
  assert.match(run(root, "next", "review", "--by", "R3", "--claim").out, /-own\.md/, "R1's own card is open to anyone else");
  const none = run(root, "next", "review", "--by", "R4");
  assert.equal(none.code, 1);
  assert.match(none.err, /Nothing in review\/ is ready/);
  assert.equal(run(root, "next", "archive").code, 2);
});

test("whoever handed a card over cannot review it, and a returned card never becomes the reviewer's", () => {
  const root = repo({ "review/fixes/2026-01-01-1000-a.md": FRONT + OUTCOME });
  writeState(root, [{ file: "2026-01-01-1000-a.md", owner: "person", moves: [{ at: "2026-01-01 11:00", from: "doing", to: "review", by: "agent" }] }]);
  assert.equal(run(root, "next", "review", "--by", "agent").code, 1, "the card is held by someone else, but agent wrote it");

  writeState(root, [{ file: "2026-01-01-1000-a.md", moves: [{ at: "2026-01-01 11:00", from: "doing", to: "review", by: "agent" }] }]);
  assert.equal(run(root, "move", "a", "doing", "--by", "reviewer").code, 0);
  assert.equal(entry(root, "a").owner, "agent");
});

test("two branches that change different cards merge without a conflict", () => {
  const root = repo({ "todo/fixes/2026-01-01-1000-middle.md": FRONT, "todo/fixes/2026-01-01-1100-last.md": FRONT });
  writeState(root, [
    { file: "2026-01-01-1000-middle.md", priority: "low" },
    { file: "2026-01-01-1100-last.md", priority: "low" },
  ]);
  const git = (...args) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], { cwd: root, encoding: "utf8" });
  const commit = (message) => {
    git("add", "-A");
    assert.equal(git("commit", "-qm", message).status, 0);
  };
  git("init", "-q", "-b", "main");
  commit("base");
  git("checkout", "-qb", "other");
  assert.equal(create(root, "fixes", "alpha").code, 0);
  assert.equal(run(root, "set", "middle", "--priority", "high").code, 0);
  commit("alpha");
  git("checkout", "-q", "main");
  assert.equal(create(root, "fixes", "alpine").code, 0);
  assert.equal(run(root, "set", "last", "--priority", "high").code, 0);
  commit("alpine");
  assert.equal(git("merge", "-q", "--no-edit", "other").status, 0);
  assert.equal(run(root, "check").code, 0);
  assert.equal(state(root).length, 4);
});

test("agents claiming at the same moment each get a different card, and no change is lost", async () => {
  const files = {};
  for (let i = 0; i < 6; i++) files[`todo/fixes/2026-01-01-10${i}0-card${i}.md`] = FRONT;
  const root = repo(files);
  const claims = await Promise.all(
    Array.from({ length: 6 }, (_, i) =>
      new Promise((done) => {
        const child = spawn(process.execPath, [SCRIPT, "next", "--by", `W${i}`, "--claim", "--json"], { cwd: root });
        let out = "";
        child.stdout.on("data", (chunk) => (out += chunk));
        child.on("close", (code) => done({ code, out }));
      }),
    ),
  );
  assert.deepEqual(claims.map((c) => c.code), [0, 0, 0, 0, 0, 0]);
  const slugs = claims.map((c) => JSON.parse(c.out).slug);
  assert.equal(new Set(slugs).size, 6, `the same card went to two agents: ${slugs}`);
  assert.equal(new Set(state(root).map((e) => e.owner)).size, 6);
  assert.equal(readdirSync(join(root, "task-plans/doing/fixes")).length, 6);
  assert.ok(!existsSync(join(root, "task-plans/.board.lock")), "the lock is released");
});

test("a lock left by a run that died is taken over; a live one is waited for", async () => {
  const root = repo({ "todo/fixes/2026-01-01-1000-a.md": FRONT });
  const lock = join(root, "task-plans/.board.lock");
  writeFileSync(lock, "999999");
  assert.equal(run(root, "set", "a", "--priority", "high").code, 0, "a fresh lock whose process is gone, as in a new clone");
  writeFileSync(lock, "");
  const old = new Date(Date.now() - 60000);
  utimesSync(lock, old, old);
  assert.equal(run(root, "set", "a", "--priority", "medium").code, 0, "an old lock");
  assert.ok(!existsSync(lock));

  writeFileSync(lock, String(process.pid));
  utimesSync(lock, old, old);
  const started = Date.now();
  const waited = new Promise((done) => {
    const child = spawn(process.execPath, [SCRIPT, "set", "a", "--priority", "low"], { cwd: root });
    child.on("close", (code) => done({ code, ms: Date.now() - started }));
  });
  setTimeout(() => rmSync(lock), 400);
  const result = await waited;
  assert.equal(result.code, 0);
  assert.ok(result.ms >= 380, `wrote after ${result.ms} ms, while the lock was still held`);
  assert.equal(entry(root, "a").priority, "low");
});

test("set refuses a dependency that would make two cards wait for each other", () => {
  const root = repo({ "todo/fixes/2026-01-01-1000-a.md": FRONT, "todo/fixes/2026-01-01-1100-b.md": FRONT, "todo/fixes/2026-01-01-1200-c.md": FRONT });
  assert.equal(run(root, "set", "a", "--depends", "b").code, 0);
  assert.equal(run(root, "set", "b", "--depends", "c").code, 0);
  const loop = run(root, "set", "c", "--depends", "a");
  assert.equal(loop.code, 2);
  assert.match(loop.err, /would wait for each other forever/);
});

test("a slug that is also the name of a folder still names the artifact", () => {
  const root = repo({ "todo/fixes/2026-01-01-1000-docs.md": FRONT });
  mkdirSync(join(root, "docs"));
  assert.equal(JSON.parse(run(root, "show", "docs").out).slug, "docs");
});

test("stats counts the columns and measures only what moves recorded", () => {
  const today = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const ago = (days) => {
    const d = new Date(today - days * 86400000);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  const root = repo({
    "todo/fixes/2026-01-01-1000-a.md": FRONT,
    "doing/fixes/2026-01-01-1100-b.md": FRONT,
    "done/fixes/2026-01-01-1200-c.md": `---\ncreated: ${ago(10)}\n---\n${OUTCOME}`,
    "done/fixes/2026-01-01-1300-d.md": FRONT + OUTCOME,
  });
  writeState(root, [
    { file: "2026-01-01-1000-a.md", priority: "high", blocked: "why" },
    { file: "2026-01-01-1100-b.md", moves: [{ at: ago(3), from: "todo", to: "doing" }] },
    { file: "2026-01-01-1200-c.md", moves: [{ at: ago(6), from: "todo", to: "doing" }, { at: ago(2), from: "doing", to: "done" }] },
  ]);
  const s = JSON.parse(run(root, "stats", "--json").out);
  assert.deepEqual(s.columns, { todo: 1, doing: 1, review: 0, done: 2, deferred: 0 });
  assert.equal(s.priority.high, 1);
  assert.deepEqual(s.finished, { inWindow: 1, lastWeek: 1 });
  assert.equal(s.cycleDays, 4);
  assert.equal(s.leadDays, 8);
  assert.equal(s.unrecorded, 1);
  assert.equal(s.blocked[0].blocked, "why");
  assert.equal(s.aging[0].days, 3);
  assert.match(run(root, "stats").out, /1 in done\/ have no recorded move/);
  assert.equal(run(root, "stats", "--days", "0").code, 2);
});

test("log lists the latest moves newest first, and a card freed from a stopped worker goes to the next one", () => {
  const root = repo();
  create(root, "fixes", "stuck", "--todo");
  assert.equal(run(root, "next", "--by", "worker-1", "--claim").code, 0);
  assert.equal(run(root, "next", "--by", "worker-2", "--claim").code, 1, "worker-2 never takes worker-1's card");
  assert.equal(run(root, "move", "stuck", "todo", "--by", "person").code, 0);
  const claimed = run(root, "next", "--by", "worker-2", "--claim");
  assert.match(claimed.out, /held by worker-2/);
  assert.equal(entry(root, "stuck").owner, "worker-2");
  const log = JSON.parse(run(root, "log", "--json").out);
  assert.deepEqual(log.map((m) => `${m.by}:${m.from}>${m.to}`), ["worker-2:todo>doing", "person:doing>todo", "worker-1:todo>doing", "M:null>todo"]);
  assert.match(run(root, "log", "-n", "1").out, /worker-2 {2}todo -> doing/);
  assert.equal(run(root, "log", "-n", "0").code, 2);
});

test("edit rewrites only the named frontmatter fields, and --sha refuses a file that changed", () => {
  const root = repo({
    "doing/fixes/2026-01-01-1000-edit.md": "---\ncreated: 2026-01-01 10:00\ncreated_by: 'Some: model'\nsummary: Old\n---\n\n## Context\n\nBody stays.\n",
  });
  const file = "task-plans/doing/fixes/2026-01-01-1000-edit.md";
  const sha = JSON.parse(run(root, "show", file).out).sha;
  assert.equal(run(root, "edit", file, "--summary", "New: value", "--issue", "12", "--sha", sha).code, 0);
  const text = readFileSync(join(root, file), "utf8");
  assert.match(text, /^summary: 'New: value'$/m);
  assert.match(text, /^issue: 12$/m);
  assert.match(text, /^created_by: 'Some: model'$/m);
  assert.match(text, /Body stays\./);
  const stale = run(root, "edit", file, "--summary", "Lost", "--sha", sha);
  assert.equal(stale.code, 3);
  assert.match(stale.err, /changed since it was read/);
  assert.equal(readFileSync(join(root, file), "utf8"), text);
  for (const args of [["--issue", "12x"], ["--summary", "two\nlines"], ["--status", "done"], []]) assert.equal(run(root, "edit", file, ...args).code, 2, args.join(" "));
  assert.equal(run(root, "edit", file, "--issue", "").code, 0);
  assert.match(readFileSync(join(root, file), "utf8"), /^issue:$/m);
  assert.equal(run(root, "check", file).code, 0);
});

test("step ticks a Plan item, ignores fenced checkboxes, and step add appends after a wrapped item", () => {
  const root = repo({
    "doing/features/2026-01-01-1000-step.md": `${FRONT}## Plan\n\n- [ ] Real\n\n\`\`\`sh\n- [ ] Fake\n\`\`\`\n\n- [x] Second item that\n      wraps here\n\n## Rationale\n\nWhy.\n`,
  });
  const file = "task-plans/doing/features/2026-01-01-1000-step.md";
  const read = () => readFileSync(join(root, file), "utf8");
  assert.equal(run(root, "step", file, "2").out.trim(), "2  done  Second item that");
  assert.equal(run(root, "step", file, "3").code, 1, "the fenced checkbox is not a Plan item");
  assert.equal(run(root, "step", "step", "1", "done").code, 0);
  assert.match(read(), /^- \[x\] Real$/m);
  assert.match(read(), /^- \[ \] Fake$/m);
  assert.match(run(root, "step", file, "1", "done").out, /is already done/);
  assert.equal(run(root, "step", file, "1", "maybe").code, 2);
  assert.equal(run(root, "step", file, "0", "done").code, 2);
  assert.equal(run(root, "step", file, "add", "Third").out.trim(), "3  added  Third");
  assert.match(read(), /- \[x\] Second item that\n {6}wraps here\n- \[ \] Third\n\n## Rationale/);
  assert.equal(run(root, "step", file, "1", "open", "--sha", "0".repeat(64)).code, 3);
  const empty = repo({ "doing/features/2026-01-01-1000-none.md": `${FRONT}## Plan\n\nNo checklist here.\n\n## Outcome\n` });
  assert.equal(run(empty, "step", "none", "1", "done").code, 1);
  assert.equal(run(empty, "step", "none", "add", "First").code, 0);
  assert.match(readFileSync(join(empty, "task-plans/doing/features/2026-01-01-1000-none.md"), "utf8"), /No checklist here\.\n- \[ \] First\n/);
});

test("write replaces the whole file from stdin, needs the sha it read, and refuses text that breaks the template", () => {
  const root = repo({ "doing/fixes/2026-01-01-1000-w.md": `${FRONT}## Context\n\nOld.\n` });
  const file = "task-plans/doing/fixes/2026-01-01-1000-w.md";
  const sha = JSON.parse(run(root, "show", file).out).sha;
  assert.equal(run(root, "write", file, { input: "x" }).code, 2, "--sha is required");
  const broken = run(root, "write", file, "--sha", sha, { input: "## Context\n\nNo frontmatter.\n" });
  assert.equal(broken.code, 1);
  assert.match(broken.err, /no frontmatter block/);
  assert.equal(run(root, "write", file, "--sha", sha, { input: `${FRONT}## Context\n\nNew.\n` }).code, 0);
  assert.match(readFileSync(join(root, file), "utf8"), /New\./);
  assert.equal(run(root, "write", file, "--sha", sha, { input: `${FRONT}Again.\n` }).code, 3);
});

test("notes lists todo/notes.md entries by section, adds at the end, and drops one without touching the rest", () => {
  const seed = "# Notes\n\nIntro paragraph.\n\n## Ordered\n\n- **[critical]** First idea.\n  It wraps.\n- Second idea\n\n## Other\n\n- Third\n";
  const root = repo({ "todo/notes.md": seed });
  const listed = JSON.parse(run(root, "notes", "--json").out);
  assert.deepEqual(
    listed.entries.map((e) => [e.n, e.section, e.text]),
    [
      [1, "Ordered", "**[critical]** First idea. It wraps."],
      [2, "Ordered", "Second idea"],
      [3, "Other", "Third"],
    ],
  );
  assert.equal(run(root, "notes", "add", "Fourth\nline").out.trim(), "added note 4");
  assert.ok(readFileSync(join(root, "task-plans/todo/notes.md"), "utf8").endsWith("- Third\n- Fourth line\n"));
  assert.equal(run(root, "notes", "drop", "2", "--sha", listed.sha).code, 3, "the file changed since it was listed");
  assert.equal(run(root, "notes", "drop", "2").code, 0);
  assert.equal(readFileSync(join(root, "task-plans/todo/notes.md"), "utf8"), "# Notes\n\nIntro paragraph.\n\n## Ordered\n\n- **[critical]** First idea.\n  It wraps.\n\n## Other\n\n- Third\n- Fourth line\n");
  assert.equal(run(root, "notes", "drop", "9").code, 2);
  const fresh = repo();
  assert.equal(run(fresh, "notes").out.trim(), "task-plans/todo/notes.md  (no notes)");
  assert.equal(run(fresh, "notes", "add", "First").code, 0);
  assert.equal(readFileSync(join(fresh, "task-plans/todo/notes.md"), "utf8"), "# Notes\n\n- First\n");
});

test("notes promote turns a note into a todo card with its tag as priority, and removes the note", () => {
  const root = repo({ "todo/notes.md": "# Notes\n\n- **[high]** Say the ring's name. Details follow\n  on a second line.\n- Keep me\n" });
  assert.equal(run(root, "notes", "promote", "1", "features").code, 2, "--by is required");
  const { code, out, err } = run(root, "notes", "promote", "1", "features", "--by", "Ann");
  assert.equal(code, 0, err);
  assert.match(out.trim(), /^task-plans\/todo\/features\/\d{4}-\d{2}-\d{2}-\d{4}-say-the-ring-s-name\.md$/);
  const text = readFileSync(join(root, out.trim()), "utf8");
  assert.match(text, /^summary: "Say the ring's name\."$/m);
  assert.match(text, /## Context\n\n\*\*\[high\]\*\* Say the ring's name\. Details follow\non a second line\.\n/);
  assert.equal(entry(root, "say-the-ring-s-name").priority, "high");
  assert.equal(readFileSync(join(root, "task-plans/todo/notes.md"), "utf8"), "# Notes\n\n- Keep me\n");
  assert.equal(run(root, "notes", "promote", "1", "nope", "--by", "Ann").code, 2);
  assert.match(readFileSync(join(root, "task-plans/todo/notes.md"), "utf8"), /Keep me/, "a refused promote keeps the note");
  assert.equal(run(root, "check").code, 0);
});

test("a wrong command or argument count says what was expected", () => {
  const root = repo();
  const unknown = run(root, "mov", "a", "doing");
  assert.equal(unknown.code, 2);
  assert.match(unknown.err, /Unknown command "mov"\. Commands: .*\bmove\b/);
  const few = run(root, "move", "a");
  assert.equal(few.code, 2);
  assert.match(few.err, /Usage:\n {2}plans\.mjs move CARD STATUS/);
  assert.equal(run(root, "review").code, 0, "a status still lists that column");
});

test("--help stays short and names every command", () => {
  const help = run(repo(), "--help").out;
  assert.ok(lines(help).length <= 25, `${lines(help).length} lines`);
  for (const command of ["list", "show", "new", "move", "set", "order", "edit", "step", "write", "next", "stats", "notes", "check"]) assert.match(help, new RegExp(`\\b${command}\\b`));
});

test("headings and status lines inside fenced code are ignored", () => {
  const fenced = "```sh\n# a shell comment\n```\n";
  const root = repo({
    "doing/fixes/2026-01-01-1000-fenced.md": `${FRONT}## Context\n\n${fenced}\nThe real summary.\n`,
    "done/fixes/2026-01-01-1100-fake-outcome.md": `${FRONT}## Context\n\n~~~md\n## Outcome\n\nDone.\n**Status**: done\n~~~\n`,
  });
  assert.match(run(root).out, /1000-fenced\.md {2}The real summary\.$/m);
  const { out } = run(root, "check");
  assert.match(out, /1100-fake-outcome\.md: in done\/ without a filled ## Outcome/);
  assert.doesNotMatch(out, /status is written/);
});

test("a task-plans/ folder without status folders is not the root", () => {
  const root = repo({ "doing/fixes/2026-01-01-1000-real.md": FRONT });
  const nested = join(root, "docs");
  mkdirSync(join(nested, "task-plans"), { recursive: true });
  assert.match(run(nested).out, /task-plans\/doing\/fixes\/2026-01-01-1000-real\.md/);
});

test("check FILE reports only the named artifacts", () => {
  const root = repo({
    "done/fixes/2026-01-01-1000-old-problem.md": "# No frontmatter\n",
    "done/fixes/2026-01-02-1000-mine.md": `${FRONT}## Outcome\n\nDone.\n`,
  });
  assert.equal(run(root, "check").code, 1);
  const mine = run(join(root, "task-plans"), "check", "done/fixes/2026-01-02-1000-mine.md");
  assert.equal(mine.out.trim(), "OK  1 artifact(s)");
  assert.equal(mine.code, 0);
});

test("check finds a status in each common spelling, and only a status", () => {
  const root = repo({
    "doing/fixes/2026-01-01-1000-a.md": `${FRONT}**Status:** done\n`,
    "doing/fixes/2026-01-01-1100-b.md": `${FRONT}**Status**: Doing\n`,
    "doing/fixes/2026-01-01-1200-c.md": `${FRONT}Status: in progress\n`,
    "doing/fixes/2026-01-01-1300-d.md": `${FRONT}Status: the API answers 404.\n\n## Status\n\nThe status of the file is fine.\n`,
  });
  const { out } = run(root, "check");
  for (const name of ["1000-a", "1100-b", "1200-c"]) assert.match(out, new RegExp(`${name}\\.md: status is written`));
  assert.doesNotMatch(out, /1300-d/);
});

test("an Outcome that holds only a Notes subsection is not filled", () => {
  const root = repo({
    "done/fixes/2026-01-01-1000-notes-only.md": `${FRONT}## Outcome\n\n### Notes\n\nOnly a note.\n`,
    "done/fixes/2026-01-01-1100-both.md": `${FRONT}## Outcome\n\nShipped.\n\n### Notes\n\nA note.\n`,
  });
  const { out } = run(root, "check");
  assert.match(out, /1000-notes-only\.md: in done\/ without a filled ## Outcome/);
  assert.doesNotMatch(out, /1100-both/);
});

test("check reports a folder inside a category folder", () => {
  const root = repo();
  mkdirSync(join(root, "task-plans", "done", "features", "sub"));
  writeFileSync(join(root, "task-plans", "done", "features", "sub", "2026-02-02-1000-hidden.md"), FRONT);
  const { code, out } = run(root, "check");
  assert.equal(code, 1);
  assert.match(out, /task-plans\/done\/features\/sub: folder inside a category folder/);
});

test("new creates a missing status folder for a known category, and names every category when it refuses", () => {
  const root = tempDir("plans-clone-");
  mkdirSync(join(root, "task-plans", "done", "analysis"), { recursive: true });
  mkdirSync(join(root, "task-plans", "todo", "fixes"), { recursive: true });
  assert.match(create(root, "analysis", "fresh-clone").out, /^task-plans\/doing\/analysis\//);
  const unknown = create(root, "drafting", "x");
  assert.equal(unknown.code, 2);
  assert.match(unknown.err, /Categories here: analysis, fixes\./);
});

test("check reports a single-quoted frontmatter value that YAML rejects", () => {
  const root = repo({
    "doing/fixes/2026-01-01-1000-bad.md": "---\ncreated: x\nsummary: 'each stage's model'\n---\n",
    "doing/fixes/2026-01-01-1100-good.md": "---\ncreated: x\nsummary: 'each stage''s model'\n---\n",
  });
  const { out } = run(root, "check");
  assert.match(out, /1000-bad\.md: frontmatter summary: is not valid YAML/);
  assert.doesNotMatch(out, /1100-good/);
});

test("check reports a path that still names an artifact's old folder, and check FILE shows the paths to FILE", () => {
  const moved = "2026-01-01-1000-moved.md";
  const root = repo({
    [`done/fixes/${moved}`]: `${FRONT}## Outcome\n\nDone.\n`,
    "todo/notes.md": `- See [it](../doing/fixes/${moved}) and ../done/fixes/${moved}.\n`,
    "todo/features/2026-01-02-1000-other.md": `${FRONT}Cites ../../done/fixes/${moved} and done/fixes/2025-09-09-0900-another-repo.md.\n`,
  });
  mkdirSync(join(root, "docs"));
  writeFileSync(join(root, "docs", "notes.md"), `Intro.\n\nPlan: \`task-plans/todo/fixes/${moved}\`.\n`);
  mkdirSync(join(root, "node_modules", "pkg"), { recursive: true });
  writeFileSync(join(root, "node_modules", "pkg", "README.md"), `task-plans/doing/fixes/${moved}\n`);
  const { code, out } = run(root, "check");
  assert.equal(code, 1);
  assert.match(out, new RegExp(`^task-plans/todo/notes\\.md:1: names doing/fixes/${moved}; the artifact is now task-plans/done/fixes/${moved}$`, "m"));
  assert.match(out, new RegExp(`^docs/notes\\.md:3: names todo/fixes/${moved}`, "m"));
  assert.match(out, /2 problem\(s\)/);
  const mine = run(root, "check", `task-plans/done/fixes/${moved}`);
  assert.equal(mine.code, 1);
  assert.match(mine.out, /docs\/notes\.md:3:[\s\S]*todo\/notes\.md:1:/);
  assert.equal(run(root, "check", "task-plans/todo/features/2026-01-02-1000-other.md").code, 0);
});

test("a move that would overwrite an existing artifact is refused", () => {
  const root = repo({
    "todo/features/2026-01-01-1000-same.md": `${FRONT}## Context\n\nA\n`,
    "doing/features/2026-01-01-1000-same.md": `${FRONT}## Context\n\nB\n`,
  });
  const { code, err } = run(root, "move", "task-plans/todo/features/2026-01-01-1000-same.md", "doing");
  assert.equal(code, 1);
  assert.match(err, /already exists; the move would overwrite it/);
  assert.equal(existsSync(join(root, "task-plans/todo/features/2026-01-01-1000-same.md")), true);
});

test("a write is refused while a data file cannot be read, and the file is left as it was", () => {
  const root = repo({ "todo/fixes/2026-01-01-1000-a.md": FRONT });
  mkdirSync(stateDir(root), { recursive: true });
  const file = stateFile(root, "2026-01-01-1000-a.md");
  const unparsable = '<<<<<<< HEAD\n{"priority": "high"}\n=======\n{"priority": "medium"}\n';
  writeFileSync(file, unparsable);
  for (const args of [["set", "a", "--priority", "critical"], ["move", "a", "doing", "--by", "M"], ["order", "a", "--top"], ["new", "fixes", "other", "--summary", "S", "--by", "M"]]) {
    const { code, err } = run(root, ...args);
    assert.equal(code, 1, args[0]);
    assert.match(err, /acting on it could lose data[\s\S]*2026-01-01-1000-a\.json: not a JSON object/);
  }
  assert.equal(readFileSync(file, "utf8"), unparsable);
  assert.equal(existsSync(join(root, "task-plans/todo/fixes/2026-01-01-1000-a.md")), true, "the card did not move");
  assert.equal(readdirSync(join(root, "task-plans/doing/fixes")).length, 0, "no card was created");
  assert.equal(run(root, "check").code, 1);
});

test("a write to one card never removes another card's data", () => {
  const root = repo({ "doing/fixes/2026-01-01-1000-one.md": FRONT, "doing/fixes/2026-01-01-1100-two.md": FRONT });
  run(root, "set", "one", "--owner", "Ann", "--priority", "high");
  renameSync(join(root, "task-plans/doing/fixes/2026-01-01-1000-one.md"), join(root, "task-plans/doing/2026-01-01-1000-one.md"));
  assert.equal(run(root, "set", "two", "--priority", "low").code, 0);
  assert.equal(entry(root, "one").owner, "Ann", "the card is only in the wrong folder");
});

test("a move that cannot be placed next to its neighbour moves nothing", () => {
  const root = repo({ "todo/fixes/2026-01-01-1000-a.md": FRONT, "todo/fixes/2026-01-01-1100-b.md": FRONT + OUTCOME });
  for (const where of [["--before", "a"], ["--after", "a"]]) assert.equal(run(root, "move", "b", "doing", ...where).code, 2);
  const tree = join(root, "task-plans");
  const ops = `import { move } from ${JSON.stringify(new URL("../../skills/task-plans/scripts/lib/ops.mjs", import.meta.url).href)};`;
  for (const call of [{ status: "doing", before: "a" }, { status: "done", after: "a" }, { status: "doing", before: "a", after: "a" }]) {
    const code = `${ops} move(${JSON.stringify(tree)}, ${JSON.stringify({ ref: "b", ...call })});`;
    assert.notEqual(spawnSync(process.execPath, ["--input-type=module", "-e", code]).status, 0, JSON.stringify(call));
  }
  assert.ok(existsSync(join(tree, "todo/fixes/2026-01-01-1100-b.md")));
});

test("a card taken from the queue never keeps the old owner, and a change of category keeps the card's data", () => {
  const root = repo({ "todo/fixes/2026-01-01-1000-a.md": FRONT + OUTCOME });
  writeState(root, [{ file: "2026-01-01-1000-a.md", owner: "Ann", ownerSession: "old" }]);
  assert.equal(run(root, "move", "a", "doing").code, 0);
  assert.equal(entry(root, "a").owner, undefined, "whoever moved it is not Ann");

  run(root, "move", "a", "review", "--by", "W");
  run(root, "set", "a", "--reviewer", "R", "--blocked", "a question");
  const before = entry(root, "a");
  assert.equal(run(root, "move", "a", "review", "--category", "features", "--by", "person").code, 0);
  assert.deepEqual(entry(root, "a"), before);
});

test("anyone who worked on a card earlier cannot review it", () => {
  const root = repo({ "todo/fixes/2026-01-01-1000-a.md": FRONT + OUTCOME });
  const as = (name, ...args) => assert.equal(run(root, ...args, "--by", name, session(name)).code, 0, args.join(" "));
  as("alice", "move", "a", "doing");
  as("alice", "move", "a", "review");
  as("checker", "move", "a", "doing");
  as("checker", "move", "a", "todo");
  as("bob", "move", "a", "doing");
  as("bob", "move", "a", "review");
  assert.equal(run(root, "next", "review", "--by", "alice", session("alice")).code, 1);
  assert.equal(run(root, "next", "review", "--by", "checker", session("checker")).code, 0, "a reviewer's return is not authorship");
});

test("unreadable card data: reads warn and go on, next offers nothing", () => {
  const root = repo({ "todo/fixes/2026-01-01-1000-a.md": FRONT });
  writeState(root, [{ file: "2026-01-01-1000-a.md", depends: "b.md", moves: [{}], priority: "high" }]);
  const listed = run(root, "todo");
  assert.equal(listed.code, 0, listed.err);
  assert.match(listed.out, /-a\.md {2}\[high\]/, "the valid fields are still shown");
  assert.match(listed.err, /card data has 2 problem\(s\)/);
  assert.equal(run(root, "stats").code, 0);
  const next = run(root, "next");
  assert.equal(next.code, 1);
  assert.match(next.err, /could lose data/);
});

test("a folder that cannot be read does not fail a move", { skip: process.getuid?.() === 0 || process.platform === "win32" }, () => {
  const root = repo({ "todo/fixes/2026-01-01-1000-a.md": FRONT });
  const locked = join(root, "private");
  mkdirSync(locked, { mode: 0o000 });
  try {
    const moved = run(root, "move", "a", "doing", "--by", "M");
    assert.equal(moved.code, 0, moved.err);
  } finally {
    chmodSync(locked, 0o700);
  }
});

test("a card that finishes or comes back from review is no longer blocked", () => {
  const root = repo({ "doing/fixes/2026-01-01-1000-a.md": `${FRONT}## Context\n\nWhy.\n\n## Plan\n\n- [x] Real step\n${OUTCOME}` });
  assert.equal(run(root, "set", "a", "--blocked", "waiting").code, 0);
  assert.equal(run(root, "move", "a", "review", "--by", "M").code, 0);
  assert.equal(entry(root, "a").blocked, undefined);
  assert.equal(run(root, "set", "a", "--blocked", "a question from the reviewer").code, 0);
  assert.equal(run(root, "move", "a", "doing", "--by", "R").code, 0);
  assert.equal(entry(root, "a").blocked, undefined, "the author can resume it");
});

test("a card cannot enter review/ or done/ holding the template's Context or Plan text, and check says so", () => {
  const unfilled = `${FRONT}## Context\n\n[Concisely: why this task exists]\n\n## Plan\n\n- [ ] Step 1\n${OUTCOME}`;
  const root = repo({ "doing/fixes/2026-01-01-1000-a.md": unfilled, "done/fixes/2026-01-02-1000-b.md": unfilled });
  const { code, err } = run(root, "move", "a", "review", "--by", "M");
  assert.equal(code, 1);
  assert.match(err, /## Context is still the template placeholder; ## Plan still holds only the template item "Step 1"/);
  assert.equal(existsSync(join(root, "task-plans/doing/fixes/2026-01-01-1000-a.md")), true);
  assert.match(run(root, "check").out, /done\/fixes\/2026-01-02-1000-b\.md: ## Context is still the template placeholder/);
  assert.equal(run(root, "check", "task-plans/doing/fixes/2026-01-01-1000-a.md").code, 0, "a card being worked on is a draft");
});
