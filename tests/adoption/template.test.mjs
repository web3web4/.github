// The shipped AGENTS.md template against the CI step that checks a consumer's copy of it.
// Run: node --test tests/adoption/template.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const template = read("adoption/AGENTS-template.md");
// The `run:` block of the step, as the runner gets it: without the YAML indentation.
const step = read(".github/workflows/standards.yml")
  .split("- name: AGENTS.md is filled in")[1]
  .split(/run: \|\n/)[1]
  .split(/\n(?= {0,9}\S)/)[0]
  .replace(/^ {10}/gm, "");

// What a person setting up a repository has to replace. `[status]` and `[category]` are prose.
const PLACEHOLDER = /^> \*\*Setup guide:\*\*.*$|<!-- Setup:[\s\S]*?-->|(?:@\[[^\]\n]+\]\/)?\[(?!status\]|category\])[^\]\n]+\](?!\()|(?<=^| )\.\.\.$/gm;

const dir = mkdtempSync(join(tmpdir(), "adoption-test-"));
after(() => rmSync(dir, { recursive: true, force: true }));

function check(agents) {
  writeFileSync(join(dir, "AGENTS.md"), agents);
  return spawnSync("bash", ["-c", step], { cwd: dir, encoding: "utf8" });
}

test("the standards check passes a filled template and fails on any one placeholder left in it", () => {
  const spots = [...template.matchAll(PLACEHOLDER)];
  assert.ok(spots.length, "the template ships placeholders");
  const fill = (keep) => template.replace(PLACEHOLDER, (found, offset) => (offset === keep ? found : "x"));
  const filled = check(fill(-1));
  assert.equal(filled.status, 0, filled.stdout + filled.stderr);
  for (const spot of spots) {
    const line = template.slice(0, spot.index).split("\n").length;
    assert.equal(check(fill(spot.index)).status, 1, `line ${line}: "${spot[0]}" may stay unfilled`);
  }
});
