// Black-box tests for skills/task-plans/scripts/plans.mjs. Run: node --test engineering-standards/task-plans/plans.test.mjs
// The script runs as a child process inside temporary task-plans/ trees. Not shipped to consumers.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../../skills/task-plans/scripts/plans.mjs", import.meta.url));
const SKILL = fileURLToPath(new URL("../../skills/task-plans/SKILL.md", import.meta.url));
const FRONT = "---\ncreated: 2026-01-01 10:00\n---\n\n";
const made = [];
after(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

function tempDir(prefix) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  made.push(dir);
  return dir;
}

function repo(files = {}) {
  const root = tempDir("plans-test-");
  for (const status of ["todo", "doing", "done"]) {
    for (const category of ["features", "fixes"]) mkdirSync(join(root, "task-plans", status, category), { recursive: true });
  }
  for (const [path, text] of Object.entries(files)) writeFileSync(join(root, "task-plans", path), text);
  return root;
}

function run(cwd, ...args) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: "utf8" });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

function create(root, category, slug, ...extra) {
  return run(root, "new", category, slug, "--summary", "S", "--by", "M", ...extra);
}

test("list shows todo and doing by default, newest first, with a summary from frontmatter, title or Context", () => {
  const root = repo({
    "doing/features/2026-01-01-1000-older.md": `${FRONT}# Older task\n`,
    "doing/fixes/2026-02-01-0900-newer.md": "---\ncreated: x\nsummary: 'It''s the newer one'\n---\n",
    "done/fixes/2026-03-01-0900-finished.md": `${FRONT}## Context\n\nFirst line\ncontinues here. Second sentence.\n`,
  });
  const { code, out } = run(join(root, "task-plans", "doing"));
  assert.equal(code, 0);
  assert.deepEqual(out.trim().split("\n"), [
    "task-plans/todo/  (none)",
    "task-plans/doing/fixes/2026-02-01-0900-newer.md  It's the newer one",
    "task-plans/doing/features/2026-01-01-1000-older.md  Older task",
  ]);
  assert.equal(run(root, "done").out.trim(), "task-plans/done/fixes/2026-03-01-0900-finished.md  First line continues here.");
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

test("list -n keeps the newest N of each status", () => {
  const root = repo({ "done/features/2026-01-01-1000-a.md": FRONT, "done/fixes/2026-01-02-1000-b.md": FRONT });
  assert.equal(run(root, "list", "done", "-n", "1").out.trim(), "task-plans/done/fixes/2026-01-02-1000-b.md");
});

test("a task-plans/ folder without status folders is not the root", () => {
  const root = repo({ "doing/fixes/2026-01-01-1000-real.md": FRONT });
  const nested = join(root, "docs");
  mkdirSync(join(nested, "task-plans"), { recursive: true });
  assert.match(run(nested).out, /task-plans\/doing\/fixes\/2026-01-01-1000-real\.md/);
});

test("bad arguments and a missing task-plans/ folder exit 2", () => {
  const root = repo();
  assert.equal(run(root, "finished").code, 2);
  assert.equal(run(root, "-n", "0").code, 2);
  assert.equal(run(root, "check", "README.md").code, 2);
  const result = run(tempDir("plans-none-"));
  assert.equal(result.code, 2);
  assert.match(result.err, /No task-plans\/ folder/);
});

test("new writes the template into doing/, or todo/ with --todo, and the result passes check", () => {
  const root = repo();
  const result = run(root, "new", "features", "add-login", "--summary", "Add a login: with 'quotes'", "--by", "Model 1");
  assert.equal(result.code, 0, result.err);
  const path = result.out.trim();
  assert.match(path, /^task-plans\/doing\/features\/\d{4}-\d{2}-\d{2}-\d{4}-add-login\.md$/);
  const text = readFileSync(join(root, path), "utf8");
  assert.match(text, /^---\ncreated: \d{4}-\d{2}-\d{2} \d{2}:\d{2}\ncreated_by: 'Model 1'\nsummary: "Add a login: with 'quotes'"\n/);
  const other = repo();
  const both = run(other, "new", "fixes", "both-quotes", "--summary", `it's "both"`, "--by", "M").out.trim();
  assert.match(readFileSync(join(other, both), "utf8"), /^summary: 'it''s "both"'$/m);
  assert.match(run(other).out, /both-quotes\.md {2}it's "both"$/m);
  assert.equal(run(root).out.trim().split("\n")[1], `${path}  Add a login: with 'quotes'`);
  assert.equal(run(root, "check").code, 0);
  assert.match(create(root, "fixes", "later-work", "--todo").out, /^task-plans\/todo\/fixes\//);
});

test("new writes the same sections and placeholders as the SKILL.md template", () => {
  const skill = readFileSync(SKILL, "utf8");
  const template = /## Artifact file template\n\n```markdown\n([\s\S]*?)\n```/.exec(skill)[1];
  const root = repo();
  const written = readFileSync(join(root, create(root, "fixes", "same-template").out.trim()), "utf8");
  const body = (text) => text.replace(/^---\n[\s\S]*?\n---\n/, "").split("\n").filter((line) => line.trim());
  const templateLines = body(template);
  for (const line of body(written)) assert.ok(templateLines.includes(line), `not in the SKILL.md template: ${line}`);
  for (const field of ["created", "created_by", "summary", "issue", "pr"]) assert.match(template, new RegExp(`^${field}:`, "m"));
});

test("new refuses a task that is already open, but allows a slug that is only in done/", () => {
  const root = repo({ "doing/fixes/2025-01-01-1000-add-login.md": FRONT, "done/fixes/2025-01-01-1000-flicker.md": FRONT });
  const open = create(root, "features", "add-login");
  assert.equal(open.code, 1);
  assert.match(open.err, /already open: task-plans\/doing\/fixes\/2025-01-01-1000-add-login\.md/);
  assert.equal(create(root, "fixes", "flicker").code, 0);
});

test("new refuses an unknown category, a bad slug, missing options and a file that exists", () => {
  const root = repo();
  const unknown = create(root, "drafting", "x");
  assert.equal(unknown.code, 2);
  assert.match(unknown.err, /Categories here: (features, fixes|fixes, features)/);
  assert.equal(create(root, "features", "Bad_Slug").code, 2);
  assert.equal(run(root, "new", "features", "ok", "--by", "M").code, 2);
  assert.equal(run(root, "new", "features", "ok", "--summary", "S").code, 2);
  assert.deepEqual(readdirSync(join(root, "task-plans", "doing", "features")), []);

  const first = create(root, "fixes", "same-minute").out.trim();
  renameSync(join(root, first), join(root, first.replace("/doing/", "/done/")));
  writeFileSync(join(root, first), "");
  const clash = create(root, "fixes", "same-minute");
  assert.ok(clash.code === 1 && !clash.err.includes("    at "), clash.err);
});

test("check reports each kind of problem and ignores the project file scratch.md", () => {
  const root = repo({
    "todo/scratch.md": "# Scratch\n",
    "todo/stray.md": FRONT,
    "todo/fixes/2026-01-01-0900-twice.md": FRONT,
    "doing/features/Bad Name.md": FRONT,
    "doing/features/2026-01-01-1000-no-front.md": "# Title\n",
    "doing/features/2026-01-01-1100-no-created.md": "---\nissue:\n---\n",
    "doing/fixes/2026-01-01-1200-status-line.md": `${FRONT}**Status**: Doing\n`,
    "doing/fixes/2026-01-01-1300-status-field.md": "---\ncreated: x\nstatus: doing\n---",
    "doing/fixes/2026-01-02-0900-twice.md": FRONT,
    "done/features/2026-01-01-1400-no-outcome.md": `${FRONT}## Context\n\nC\n`,
    "done/features/2026-01-01-1500-empty-outcome.md": `${FRONT}## Outcome\n\n[What was done]\n\n### Notes\n`,
    "done/features/2026-01-01-1200-status-line.md": `${FRONT}## Outcome\n\nDone.\n`,
    "done/fixes/2026-01-01-1600-good.md": `${FRONT}## Outcome\n\nShipped, see [the PR](https://example.com).\n`,
    "done/fixes/2025-01-01-1000-good.md": `${FRONT}## Outcome\n\nAn older task with the same slug.\n`,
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
    "task-plans/done/features/2026-01-01-1400-no-outcome.md: in done/ without a filled ## Outcome",
    "task-plans/done/features/2026-01-01-1500-empty-outcome.md: in done/ without a filled ## Outcome",
    "task-plans/doing/fixes/2026-01-01-1200-status-line.md: the same file is in 2 folders",
    "task-plans/done/features/2026-01-01-1200-status-line.md: the same file is in 2 folders",
    'task-plans/todo/fixes/2026-01-01-0900-twice.md: "twice" is open 2 times',
    'task-plans/doing/fixes/2026-01-02-0900-twice.md: "twice" is open 2 times',
  ];
  for (const line of expected) assert.ok(out.includes(line), `missing: ${line}\n${out}`);
  assert.ok(!/scratch|-good\.md/.test(out), out);
  assert.match(out, /12 problem\(s\) in 12 artifact\(s\)\n$/);
});

test("check reports a leftover backlog.md as a stray", () => {
  const root = repo({
    "todo/backlog.md": "# Backlog\n\n- an item\n",
    "todo/scratch.md": "# Scratch\n",
  });
  const { code, out } = run(root, "check");
  assert.equal(code, 1);
  assert.match(out, /^task-plans\/todo\/backlog\.md: not inside a category folder$/m);
  assert.ok(!/scratch\.md/.test(out), out);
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

test("check FILE accepts the path list prints, from any folder", () => {
  const root = repo({ "doing/fixes/2026-01-01-1000-mine.md": FRONT });
  const printed = run(root).out.match(/^(task-plans\/doing\/\S+)/m)[1];
  assert.equal(run(join(root, "task-plans", "doing"), "check", printed).out.trim(), "OK  1 artifact(s)");
  assert.equal(run(join(root, "task-plans", "doing"), "check", "fixes/2026-01-01-1000-mine.md").code, 0);
});

test("todo/deferred/ is listed only when asked and does not block a slug", () => {
  const root = repo({ "todo/fixes/2026-01-01-0900-now.md": FRONT });
  mkdirSync(join(root, "task-plans", "todo", "deferred"));
  writeFileSync(join(root, "task-plans", "todo", "deferred", "2026-01-01-1000-later.md"), FRONT);
  assert.doesNotMatch(run(root).out, /later/);
  assert.equal(run(root, "deferred").out.trim(), "task-plans/todo/deferred/2026-01-01-1000-later.md");
  assert.equal(create(root, "features", "later").code, 0);
  assert.equal(run(root, "check").code, 0);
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
    "todo/scratch.md": `- See [it](../doing/fixes/${moved}) and ../done/fixes/${moved}.\n`,
    "todo/features/2026-01-02-1000-other.md": `${FRONT}Cites ../../done/fixes/${moved} and done/fixes/2025-09-09-0900-another-repo.md.\n`,
  });
  mkdirSync(join(root, "docs"));
  writeFileSync(join(root, "docs", "notes.md"), `Intro.\n\nPlan: \`task-plans/todo/fixes/${moved}\`.\n`);
  mkdirSync(join(root, "node_modules", "pkg"), { recursive: true });
  writeFileSync(join(root, "node_modules", "pkg", "README.md"), `task-plans/doing/fixes/${moved}\n`);
  const { code, out } = run(root, "check");
  assert.equal(code, 1);
  assert.match(out, new RegExp(`^task-plans/todo/scratch\\.md:1: names doing/fixes/${moved}; the artifact is now task-plans/done/fixes/${moved}$`, "m"));
  assert.match(out, new RegExp(`^docs/notes\\.md:3: names todo/fixes/${moved}`, "m"));
  assert.match(out, /2 problem\(s\)/);
  const mine = run(root, "check", `task-plans/done/fixes/${moved}`);
  assert.equal(mine.code, 1);
  assert.match(mine.out, /notes\.md:3:[\s\S]*scratch\.md:1:/);
  assert.equal(run(root, "check", "task-plans/todo/features/2026-01-02-1000-other.md").code, 0);
});

test("check passes after a correct move to done/, and --help stays short", () => {
  const root = repo();
  const path = create(root, "fixes", "small-fix").out.trim();
  const donePath = path.replace("/doing/", "/done/");
  renameSync(join(root, path), join(root, donePath));
  assert.equal(run(root, "check", donePath).code, 1);
  const text = readFileSync(join(root, donePath), "utf8").replace(/^\[What was done.*\]$/m, "Fixed.");
  writeFileSync(join(root, donePath), text);
  assert.equal(run(root, "check").out.trim(), "OK  1 artifact(s)");
  assert.ok(run(root, "--help").out.trim().split("\n").length <= 25);
});

test("list --json prints the index fields, and show adds content and sha", () => {
  const root = repo({
    "doing/features/2026-01-01-1000-one.md": "---\ncreated: 2026-01-01 10:00\nsummary: One\ncategory: features\nissue: 7\n---\n\n## Context\n\nWhy.\n\n## Plan\n\n- [x] First\n- [ ] Second\n\n---\n\n## Outcome\n\nDone.\n",
  });
  const rows = JSON.parse(run(root, "list", "doing", "--json").out);
  assert.equal(rows.length, 1);
  assert.equal(run(root, "list", "todo", "--json").out.trim(), "[]", "an empty folder is still valid JSON");
  assert.deepEqual(rows[0], {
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
    sha: rows[0].sha,
  });
  assert.match(rows[0].sha, /^[0-9a-f]{64}$/);
  assert.equal(run(root, "list", "doing", "-n", "0", "--json").code, 2);

  const shown = JSON.parse(run(root, "show", "task-plans/doing/features/2026-01-01-1000-one.md").out);
  assert.equal(shown.content.includes("## Plan"), true);
  assert.equal(shown.sha, rows[0].sha);
  assert.deepEqual(
    shown.steps.map((s) => [s.n, s.done, s.text]),
    [
      [1, true, "First"],
      [2, false, "Second"],
    ],
  );
  // The same two path forms work: relative to task-plans/, and from the repository root.
  assert.equal(JSON.parse(run(join(root, "task-plans"), "show", "doing/features/2026-01-01-1000-one.md").out).slug, "one");
  assert.equal(run(root, "show", "one").code, 2, "a bare slug is not a path");
  assert.equal(run(root, "show", "nope").code, 2);
  assert.equal(run(root, "show").code, 2);
});

test("edit rewrites only the named frontmatter fields and keeps the YAML valid", () => {
  const root = repo({
    "doing/fixes/2026-01-01-1000-edit.md": "---\ncreated: 2026-01-01 10:00\ncreated_by: 'Some: model'\nsummary: Old\ncategory: fixes\n---\n\n## Context\n\nBody stays.\n",
  });
  const file = "task-plans/doing/fixes/2026-01-01-1000-edit.md";
  assert.equal(run(root, "edit", file, "--summary", "New: value", "--issue", "12").code, 0);
  const text = readFileSync(join(root, file), "utf8");
  assert.match(text, /^summary: 'New: value'$/m);
  assert.match(text, /^issue: 12$/m);
  assert.match(text, /^created_by: 'Some: model'$/m);
  assert.match(text, /Body stays\./);
  assert.equal(run(root, "check", file).code, 0);

  assert.equal(run(root, "edit", file, "--issue", "12x").code, 2);
  assert.equal(run(root, "edit", file, "--summary", "two\nlines").code, 2);
  assert.equal(run(root, "edit", file, "--status", "done").code, 2);
  assert.equal(run(root, "edit", file).code, 2, "edit with no option names nothing to change");
  assert.equal(readFileSync(join(root, file), "utf8"), text, "a refused edit leaves the file alone");
  // An empty value clears the field: the key stays with nothing after it, and `list` falls back.
  assert.equal(run(root, "edit", file, "--issue", "").code, 0);
  assert.match(readFileSync(join(root, file), "utf8"), /^issue:$/m);
  assert.equal(run(root, "check", file).code, 0);
});

test("step ticks a Plan item, counts nothing inside a fenced block, and refuses a bad index", () => {
  const root = repo({
    "doing/features/2026-01-01-1000-step.md": `${FRONT}## Plan\n\n- [ ] Real\n\n\`\`\`sh\n- [ ] Fake\n\`\`\`\n\n- [x] Second\n`,
  });
  const file = "task-plans/doing/features/2026-01-01-1000-step.md";
  const read = () => readFileSync(join(root, file), "utf8");
  assert.equal(run(root, "step", file, "2").out.trim(), "2  done  Second");
  assert.equal(run(root, "step", file, "3").code, 1, "the fenced checkbox is not a Plan item");
  assert.equal(run(root, "step", file, "1", "done").code, 0);
  assert.match(read(), /^- \[x\] Real$/m);
  assert.match(read(), /^- \[ \] Fake$/m, "a fenced checkbox is never changed");
  assert.equal(run(root, "step", file, "1", "done").code, 0, "ticking twice is not an error");
  assert.equal(run(root, "step", file, "1", "open").code, 0);
  assert.match(read(), /^- \[ \] Real$/m);
  assert.equal(run(root, "step", file, "1", "maybe").code, 2);
  assert.equal(run(root, "step", file, "0", "done").code, 2);
  const empty = repo({ "doing/features/2026-01-01-1000-none.md": `${FRONT}## Plan\n\nNo checklist here.\n` });
  assert.equal(run(empty, "step", "task-plans/doing/features/2026-01-01-1000-none.md", "1", "done").code, 1);
});

test("move renames the artifact, keeps the filename, and reports the stale paths it creates", () => {
  const root = repo({
    "doing/fixes/2026-01-01-1000-move.md": `${FRONT}## Context\n\nWhy.\n\n## Plan\n\n- [ ] Item\n\n---\n\n## Outcome\n\nDone.\n`,
  });
  const file = "task-plans/doing/fixes/2026-01-01-1000-move.md";
  mkdirSync(join(root, "docs"));
  writeFileSync(join(root, "docs", "notes.md"), "See task-plans/doing/fixes/2026-01-01-1000-move.md.\n");

  const { code, out } = run(root, "move", file, "done");
  assert.equal(code, 1, "the move stands, but a path still names the old folder");
  assert.match(out, /task-plans\/doing\/fixes\/2026-01-01-1000-move\.md -> task-plans\/done\/fixes\/2026-01-01-1000-move\.md/);
  assert.match(out, /docs\/notes\.md:1/);
  assert.equal(existsSync(join(root, file)), false);
  assert.equal(readdirSync(join(root, "task-plans/done/fixes")).join(), "2026-01-01-1000-move.md");

  writeFileSync(join(root, "docs", "notes.md"), "See task-plans/done/fixes/2026-01-01-1000-move.md.\n");
  assert.equal(run(root, "move", "task-plans/done/fixes/2026-01-01-1000-move.md", "done").code, 0, "already there");
  const out2 = run(root, "move", "task-plans/done/fixes/2026-01-01-1000-move.md", "doing", "--category", "features");
  assert.equal(out2.code, 1, "the move left the note naming done/fixes/");
  writeFileSync(join(root, "docs", "notes.md"), "See task-plans/doing/features/2026-01-01-1000-move.md.\n");
  assert.equal(run(root, "check").out.trim(), "OK  1 artifact(s)");
  assert.equal(run(root, "move", "task-plans/doing/features/2026-01-01-1000-move.md", "done", "--category", "Bad Name").code, 2);
  assert.equal(run(root, "move", "task-plans/doing/features/2026-01-01-1000-move.md", "archived").code, 2);

  // deferred/ has no category folders, and only todo/ can be deferred.
  const deferred = run(root, "move", "task-plans/doing/features/2026-01-01-1000-move.md", "deferred");
  assert.equal(deferred.code, 2);
  const toTodo = run(root, "move", "task-plans/doing/features/2026-01-01-1000-move.md", "todo");
  assert.equal(toTodo.code, 1, "the move stands and reports the path it left behind");
  assert.match(toTodo.out, /docs\/notes\.md:1/);
  writeFileSync(join(root, "docs", "notes.md"), "See task-plans/todo/features/2026-01-01-1000-move.md.\n");
  assert.equal(run(root, "move", "task-plans/todo/features/2026-01-01-1000-move.md", "deferred").code, 1);
  writeFileSync(join(root, "docs", "notes.md"), "See task-plans/todo/deferred/2026-01-01-1000-move.md.\n");
  assert.equal(existsSync(join(root, "task-plans", "todo/deferred/2026-01-01-1000-move.md")), true);
  assert.equal(run(root, "move", "task-plans/todo/deferred/2026-01-01-1000-move.md", "todo").code, 2, "it needs a category");
  assert.equal(run(root, "list", "deferred").out.trim(), "task-plans/todo/deferred/2026-01-01-1000-move.md  Why.");
  assert.equal(run(root, "list").out.includes("2026-01-01-1000-move.md"), false, "the default list skips deferred");
  assert.equal(run(root, "move", "task-plans/todo/deferred/2026-01-01-1000-move.md", "todo", "--category", "features").code, 1);
  writeFileSync(join(root, "docs", "notes.md"), "See task-plans/todo/features/2026-01-01-1000-move.md.\n");
  assert.equal(run(root, "check").out.trim(), "OK  1 artifact(s)");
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
