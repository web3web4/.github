#!/usr/bin/env node
// Lists, creates and checks task-plans artifacts. Node 18+, no dependencies.
// This is the interface for agents, and the script that owns the rules; board.mjs is the same
// folders for a person, and runs this script for every action.
// Behaviour is documented in the task-plans skill (web3web4/.github, skills/task-plans/SKILL.md).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

const STATUSES = ["todo", "doing", "done"];
const DEFERRED = "deferred";
const PROJECT_FILES = new Set(["backlog.md", "scratch.md"]);
const NAME = /^(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})-([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const OPEN = new Set(["todo", "doing"]);
const PLACEHOLDER = /^\[.*\]$/;
const STATUS_LINE =
  /^\s*(?:\*\*status:\*\*|\*\*status\*\*:|status:)\s*[*_]*\s*(?:to ?do|doing|done|complete|completed|in[ -]progress|pending|planned|open|closed|blocked|deferred|draft|wip|finished|abandoned|cancell?ed|active|ongoing)\b/i;
const SUMMARY_WIDTH = 110;
// <status>/<category>/<artifact file name>, as cited in any Markdown file, absolute or relative.
const REFERENCE = /(?<![\w-])(?:todo|doing|done)\/[a-z0-9]+(?:-[a-z0-9]+)*\/(\d{4}-\d{2}-\d{2}-\d{4}-[a-z0-9]+(?:-[a-z0-9]+)*\.md)/g;
const SKIPPED_FOLDERS = new Set(["node_modules"]);

const HELP = `plans.mjs - list, create, edit and check task-plans artifacts. Run it anywhere inside the repository.

Usage:
  node plans.mjs [list] [todo|doing|done|deferred]... [-n N] [--json]
  node plans.mjs show PATH
  node plans.mjs new <category> <slug> --summary TEXT --by MODEL [--todo]
  node plans.mjs move PATH <status> [--category NAME]
  node plans.mjs edit PATH [--summary TEXT] [--issue N] [--pr N]
  node plans.mjs step PATH N [done|open]
  node plans.mjs check [PATH]...

list   One line per artifact, newest first: path, then summary. Default: todo and doing
       (todo/deferred/ only when asked). -n N keeps the N newest. --json prints fields
       instead; not a source of work. PATH is any form that names an artifact.
new    Writes <status>/<category>/YYYY-MM-DD-HHmm-<slug>.md from the template, in doing/
       (or todo/ with --todo). The category must exist. Refuses a slug already open.
move   Renames the artifact into <status>[/<category>], then reports the paths that still
       name its old folder. edit rewrites the named frontmatter fields, step N ticks the
       Nth \`- [ ]\` item of ## Plan. None of them use git; show PATH prints one artifact.
check  Reports artifacts that break the template, and any path naming an artifact's old folder.

Exit codes:
  0  done
  1  a problem found or refused; a move that left stale paths
  2  bad arguments, or no task-plans/ folder found`;

class UsageError extends Error {}

function findRoot(from) {
  for (let dir = from; ; dir = dirname(dir)) {
    const candidate = join(dir, "task-plans");
    if (STATUSES.some((status) => isDir(join(candidate, status)))) return candidate;
    if (dirname(dir) === dir) throw new UsageError("No task-plans/ folder with todo/, doing/ or done/ in this directory or any parent.");
  }
}

function show(root, path) {
  return relative(dirname(root), path).split(sep).join("/");
}

// An artifact is named by a path relative to the root or to its parent folder.
function locate(root, file) {
  const found = [resolve(file), resolve(dirname(root), file)].find((path) => existsSync(path));
  return found ? realpathSync(found) : resolve(file);
}

function isDir(path) {
  return existsSync(path) && statSync(path).isDirectory();
}

function entries(dir) {
  return readdirSync(dir, { withFileTypes: true }).filter((e) => !e.name.startsWith("."));
}

function collect(root) {
  const artifacts = [];
  const strays = [];
  const categories = new Set();
  const addFiles = (status, category, dir) => {
    for (const entry of entries(dir)) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) strays.push({ path, message: "folder inside a category folder; artifacts sit directly in it" });
      if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
      const match = NAME.exec(entry.name);
      artifacts.push({ status, category, file: entry.name, path, slug: match ? match[6] : entry.name.replace(/\.md$/, "") });
    }
  };
  for (const status of STATUSES) {
    const statusDir = join(root, status);
    if (!isDir(statusDir)) continue;
    for (const entry of entries(statusDir)) {
      const path = join(statusDir, entry.name);
      if (entry.isFile() && entry.name.endsWith(".md") && !PROJECT_FILES.has(entry.name)) {
        strays.push({ path, message: "not inside a category folder" });
      }
      if (!entry.isDirectory()) continue;
      if (status === "todo" && entry.name === DEFERRED) {
        addFiles(DEFERRED, null, path);
      } else {
        categories.add(entry.name);
        addFiles(status, entry.name, path);
      }
    }
  }
  return { artifacts, strays, categories };
}

function frontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if (!match) return null;
  const fields = {};
  for (const line of match[1].split(/\r?\n/)) {
    const field = /^([A-Za-z_]+):\s*(.*)$/.exec(line);
    if (field) fields[field[1]] = unquote(field[2].trim());
  }
  return fields;
}

function badQuoting(value) {
  if (!value.startsWith("'")) return false;
  return value.length < 2 || !value.endsWith("'") || value.slice(1, -1).replace(/''/g, "").includes("'");
}

function rawFrontmatter(text) {
  return /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)?.[1].split(/\r?\n/) ?? [];
}

function unquote(value) {
  if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1).replace(/''/g, "'");
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) return value.slice(1, -1);
  return value;
}

// Blanks fenced code, so a `# comment` in a shell block is never read as a heading.
function prose(text) {
  let fence = null;
  return text.split(/\r?\n/).map((line) => {
    const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (marker && marker[0] === fence[0] && marker.length >= fence.length) fence = null;
      return "";
    }
    if (marker) {
      fence = marker;
      return "";
    }
    return line;
  });
}

function section(text, heading, stop = /^## /) {
  const lines = prose(text);
  const start = lines.findIndex((line) => line.trim() === `## ${heading}`);
  if (start === -1) return null;
  const body = [];
  for (const line of lines.slice(start + 1)) {
    if (/^## /.test(line) || stop.test(line)) break;
    body.push(line);
  }
  return body;
}

function summaryOf(text) {
  const fromFrontmatter = frontmatter(text)?.summary;
  if (fromFrontmatter) return fromFrontmatter;
  const title = prose(text).map((line) => /^# (.+)$/.exec(line)).find(Boolean);
  if (title) return title[1].trim();
  const paragraph = [];
  for (const line of section(text, "Context") ?? []) {
    if (line.trim()) paragraph.push(line.trim());
    else if (paragraph.length) break;
  }
  const joined = paragraph.join(" ");
  return /^.+?[.!?](?=\s|$)/.exec(joined)?.[0] ?? joined;
}

function clip(text) {
  return text.length > SUMMARY_WIDTH ? `${text.slice(0, SUMMARY_WIDTH - 1)}…` : text;
}

const STEP = /^\s*- \[( |x|X)\]/;

// Line range of the ## Plan body, with fenced code already blanked by prose().
function planRange(text) {
  const lines = prose(text);
  const start = lines.findIndex((line) => line.trim() === "## Plan");
  if (start === -1) return null;
  for (let i = start + 1; i < lines.length; i++) if (/^## /.test(lines[i])) return { start, end: i };
  return { start, end: lines.length };
}

// Plan checklist items in document order, numbered from 1. `line` is the 0-based file line.
function stepsOf(text) {
  const range = planRange(text);
  if (!range) return [];
  const lines = prose(text);
  const steps = [];
  for (let i = range.start + 1; i < range.end; i++) {
    if (!STEP.test(lines[i])) continue;
    const done = /^\s*- \[[xX]\]/.test(lines[i]);
    steps.push({ n: steps.length + 1, line: i, done, text: lines[i].replace(/^\s*- \[[ xX]\]\s?/, "").trim() });
  }
  return steps;
}

function fieldsOf(root, a) {
  const { text, sha } = readBody(a.path);
  const fields = frontmatter(text) ?? {};
  const steps = stepsOf(text);
  return {
    status: a.status,
    category: a.category,
    file: a.file,
    path: show(root, a.path),
    slug: a.slug,
    created: fields.created || null,
    createdBy: fields.created_by || null,
    summary: summaryOf(text),
    issue: fields.issue || null,
    pr: fields.pr || null,
    stepsDone: steps.filter((s) => s.done).length,
    stepsTotal: steps.length,
    sha,
  };
}

function findArtifact(root, file) {
  const path = locate(root, file);
  const found = collect(root).artifacts.find((a) => realpathSync(a.path) === path);
  if (!found) throw new UsageError(`Not an artifact under ${show(root, root)}/: ${file}`);
  return found;
}

function readBody(path) {
  const bytes = readFileSync(path);
  const text = bytes.toString("utf8");
  return { bytes, text, sha: createHash("sha256").update(bytes).digest("hex"), eol: /\r?\n/.exec(text)?.[0] ?? "\n" };
}

function list(root, args) {
  const statuses = [];
  let limit = Infinity;
  let json = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "-n") {
      limit = Number(args[++i]);
      if (!Number.isInteger(limit) || limit < 1) throw new UsageError("-n needs a positive whole number.");
    } else if (args[i] === "--json") {
      json = true;
    } else if (STATUSES.includes(args[i]) || args[i] === DEFERRED) {
      statuses.push(args[i]);
    } else {
      throw new UsageError(`Unknown argument for list: ${args[i]}`);
    }
  }
  const { artifacts } = collect(root);
  if (json) {
    const wanted = statuses.length ? statuses : ["todo", "doing"];
    const rows = artifacts
      .filter((a) => wanted.includes(a.status))
      .sort((a, b) => b.file.localeCompare(a.file))
      .map((a) => fieldsOf(root, a));
    const kept = [];
    for (const status of wanted) kept.push(...rows.filter((r) => r.status === status).slice(0, limit));
    console.log(JSON.stringify(kept, null, 2));
    return 0;
  }
  for (const status of statuses.length ? statuses : ["todo", "doing"]) {
    const rows = artifacts
      .filter((a) => a.status === status)
      .sort((a, b) => b.file.localeCompare(a.file))
      .slice(0, limit);
    const folder = status === DEFERRED ? join(root, "todo", DEFERRED) : join(root, status);
    if (!rows.length) console.log(`${show(root, folder)}/  (none)`);
    for (const a of rows) {
      const summary = clip(summaryOf(readFileSync(a.path, "utf8")));
      console.log(`${show(root, a.path)}${summary ? `  ${summary}` : ""}`);
    }
  }
  return 0;
}

function timestamp(now) {
  const pad = (n) => String(n).padStart(2, "0");
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return { file: `${day}-${pad(now.getHours())}${pad(now.getMinutes())}`, text: `${day} ${pad(now.getHours())}:${pad(now.getMinutes())}` };
}

// Double quotes only when they avoid escaping, which is also the form Prettier writes.
function yamlString(value) {
  if (value.includes("'") && !/["\\]/.test(value)) return `"${value}"`;
  return `'${value.replace(/'/g, "''")}'`;
}

function create(root, args) {
  const positional = [];
  const options = { todo: false };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--todo") options.todo = true;
    else if (arg === "--summary" || arg === "--by") {
      const value = args[++i];
      if (!value || !value.trim()) throw new UsageError(`${arg} needs a value.`);
      options[arg.slice(2)] = value.trim();
    } else if (arg.startsWith("-")) throw new UsageError(`Unknown option for new: ${arg}`);
    else positional.push(arg);
  }
  if (positional.length !== 2) throw new UsageError("new needs exactly <category> and <slug>.");
  const [category, slug] = positional;
  if (!SLUG.test(slug)) throw new UsageError(`Slug must be lowercase words joined by hyphens: ${slug}`);
  if (!options.summary) throw new UsageError("new needs --summary: one line that says what the task is.");
  if (/[\r\n]/.test(options.summary)) throw new UsageError("--summary must be one line.");
  if (!options.by) throw new UsageError("new needs --by: your model name and version.");

  const status = options.todo ? "todo" : "doing";
  const { artifacts, categories } = collect(root);
  if (!categories.has(category)) {
    const known = [...categories].sort().join(", ") || "none";
    throw new UsageError(
      `Unknown category "${category}". Categories here: ${known}. If AGENTS.md names a new one, create task-plans/todo/${category}/ first.`,
    );
  }
  const folder = join(root, status, category);
  // Git does not keep empty folders, so a fresh clone can lack this one.
  mkdirSync(folder, { recursive: true });
  const open = artifacts.find((a) => OPEN.has(a.status) && a.slug === slug);
  if (open) {
    console.error(`"${slug}" is already open: ${show(root, open.path)}. One task, one artifact.`);
    return 1;
  }

  const now = timestamp(new Date());
  const path = join(folder, `${now.file}-${slug}.md`);
  const body = [
    "---",
    `created: ${now.text}`,
    `created_by: ${yamlString(options.by)}`,
    `summary: ${yamlString(options.summary)}`,
    "issue:",
    "pr:",
    "---",
    "",
    "## Context",
    "",
    "[Concisely: why this task exists]",
    "",
    "## Plan",
    "",
    "- [ ] Step 1",
    "",
    "---",
    "",
    "## Outcome",
    "",
    "[What was done and why, concisely. Filled when the work moves to done/]",
    "",
  ].join("\n");
  try {
    writeFileSync(path, body, { flag: "wx" });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    console.error(`${show(root, path)} already exists.`);
    return 1;
  }
  console.log(show(root, path));
  return 0;
}

function showCommand(root, args) {
  if (args.length !== 1 || !args[0]) throw new UsageError("show needs exactly one artifact path.");
  const a = findArtifact(root, args[0]);
  const { text, sha } = readBody(a.path);
  console.log(JSON.stringify({ ...fieldsOf(root, a), content: text, sha, steps: stepsOf(text) }, null, 2));
  return 0;
}

function parseOptions(args, names) {
  const options = {};
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith("--")) {
      const name = arg.slice(2);
      if (!names.includes(name)) throw new UsageError(`Unknown option for this command: ${arg}`);
      const value = args[++i];
      if (value === undefined || value.startsWith("--")) throw new UsageError(`${arg} needs a value.`);
      options[name] = value;
    } else if (arg.startsWith("-")) {
      throw new UsageError(`Unknown option for this command: ${arg}`);
    } else {
      positional.push(arg);
    }
  }
  return { options, positional };
}

function moveCommand(root, args) {
  const { options, positional } = parseOptions(args, ["category"]);
  if (positional.length !== 2) throw new UsageError("move needs exactly PATH and <status>.");
  const [file, status] = positional;
  if (!STATUSES.includes(status) && status !== DEFERRED) {
    throw new UsageError(`Unknown status "${status}". Use ${[...STATUSES, DEFERRED].join(", ")}.`);
  }
  const a = findArtifact(root, file);
  if (status === DEFERRED) {
    if (options.category) throw new UsageError("deferred/ has no category folders.");
    if (a.status !== "todo") throw new UsageError("deferred/ sits under todo/; only an artifact in todo/ can be deferred.");
  }
  const category = status === DEFERRED ? null : (options.category ?? a.category);
  if (status !== DEFERRED && !category) {
    throw new UsageError("This artifact is in todo/deferred/; name the category folder to move it back to with --category.");
  }
  if (!SLUG.test(category)) throw new UsageError(`Category must be lowercase words joined by hyphens: ${category}`);

  const folder = status === DEFERRED ? join(root, "todo", DEFERRED) : join(root, status, category);
  if (dirname(a.path) === resolve(folder)) {
    console.log(`${show(root, a.path)} is already in ${show(root, folder)}/.`);
    return 0;
  }
  const target = join(folder, a.file);
  if (existsSync(target)) {
    console.error(`${show(root, target)} already exists; the move would overwrite it.`);
    return 1;
  }
  mkdirSync(folder, { recursive: true });
  renameSync(a.path, target);
  console.log(`${show(root, a.path)} -> ${show(root, target)}`);

  const stale = stalePaths(root, collect(root).artifacts).filter((s) => realpathSync(s.target) === realpathSync(target));
  for (const s of stale) console.log(`${show(root, s.path)}:${s.line}: names ${s.cited}; the artifact is now ${show(root, target)}`);
  if (stale.length) {
    console.log(`${stale.length} path(s) still name the old folder. Fix them; the move stands.`);
    return 1;
  }
  return 0;
}

const EDITABLE = ["summary", "issue", "pr"];

function editCommand(root, args) {
  const { options, positional } = parseOptions(args, EDITABLE);
  if (positional.length !== 1) throw new UsageError("edit needs exactly one artifact PATH.");
  const names = Object.keys(options);
  if (!names.length) throw new UsageError(`edit needs at least one of ${EDITABLE.map((name) => `--${name}`).join(", ")}.`);
  const a = findArtifact(root, positional[0]);
  const { text, eol } = readBody(a.path);
  const lines = text.split(/\r?\n/);
  const end = lines.findIndex((line, index) => index > 0 && line.trim() === "---");
  if (lines[0]?.trim() !== "---" || end === -1) {
    console.error(`${show(root, a.path)} has no frontmatter block to edit.`);
    return 1;
  }
  const written = [];
  for (const name of names) {
    let value = options[name].trim();
    if (name === "summary") {
      if (/[\r\n]/.test(options[name])) throw new UsageError("--summary must be one line.");
    } else if (value && !/^\d+$/.test(value)) {
      throw new UsageError(`--${name} needs a number, or an empty value to clear it.`);
    }
    const rendered = value ? `${name}: ${name === "summary" ? yamlString(value) : value}` : `${name}:`;
    const index = lines.findIndex((line, position) => position > 0 && position < end && line.startsWith(`${name}:`));
    if (index === -1) lines.splice(end, 0, rendered);
    else lines[index] = rendered;
    written.push(`${name}=${value || "(empty)"}`);
  }
  writeFileSync(a.path, lines.join(eol));
  console.log(`${show(root, a.path)}  ${written.join("  ")}`);
  return 0;
}

function stepCommand(root, args) {
  const positional = [];
  for (const arg of args) {
    if (arg.startsWith("-")) throw new UsageError(`Unknown option for step: ${arg}`);
    positional.push(arg);
  }
  if (positional.length < 2 || positional.length > 3) throw new UsageError("step needs PATH and the item number, optionally done or open.");
  const [file, raw, state] = positional;
  if (state !== undefined && state !== "done" && state !== "open") throw new UsageError(`Unknown state "${state}". Use done or open.`);
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) throw new UsageError("step counts Plan items from 1.");
  const a = findArtifact(root, file);
  const { text, eol } = readBody(a.path);
  const steps = stepsOf(text);
  if (!steps.length) {
    console.log(`${show(root, a.path)} has no "- [ ]" items under ## Plan.`);
    return 1;
  }
  const step = steps.find((s) => s.n === n);
  if (!step) {
    console.log(`${show(root, a.path)} has ${steps.length} Plan item(s); there is no item ${n}.`);
    return 1;
  }
  if (!state) {
    console.log(`${n}  ${step.done ? "done" : "open"}  ${step.text}`);
    return 0;
  }
  if (step.done === (state === "done")) {
    console.log(`${n} is already ${state}  ${step.text}`);
    return 0;
  }
  const lines = text.split(/\r?\n/);
  lines[step.line] = state === "done" ? lines[step.line].replace("- [ ]", "- [x]") : lines[step.line].replace(/- \[[xX]\]/, "- [ ]");
  writeFileSync(a.path, lines.join(eol));
  console.log(`${n}  ${state}  ${step.text}`);
  return 0;
}

function markdownFiles(dir, found = []) {
  for (const entry of entries(dir).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(dir, entry.name);
    if (entry.isDirectory() && !SKIPPED_FOLDERS.has(entry.name)) markdownFiles(path, found);
    else if (entry.isFile() && entry.name.endsWith(".md")) found.push(path);
  }
  return found;
}

// A move changes the folder, so every path that names the old folder is wrong.
// A file name that is not an artifact here (another repository's) is skipped.
function stalePaths(root, artifacts) {
  const byFile = new Map();
  for (const a of artifacts) byFile.set(a.file, [...(byFile.get(a.file) ?? []), a]);
  const stale = [];
  for (const path of markdownFiles(dirname(root))) {
    readFileSync(path, "utf8")
      .split(/\r?\n/)
      .forEach((text, index) => {
        for (const match of text.matchAll(REFERENCE)) {
          const targets = byFile.get(match[1]) ?? [];
          const current = targets.map((a) => relative(root, a.path).split(sep).join("/"));
          if (!targets.length || current.includes(match[0])) continue;
          stale.push({ path, line: index + 1, cited: match[0], target: targets[0].path });
        }
      });
  }
  return stale;
}

function check(root, files) {
  const { artifacts, strays } = collect(root);
  const problems = [];
  const report = (path, message) => problems.push({ path, line: `${show(root, path)}: ${message}` });

  for (const stray of strays) report(stray.path, stray.message);
  const byFile = new Map();
  const openBySlug = new Map();
  for (const a of artifacts) {
    const text = readFileSync(a.path, "utf8");
    if (!NAME.test(a.file)) report(a.path, "file name is not YYYY-MM-DD-HHmm-<lowercase-slug>.md");
    const fields = frontmatter(text);
    if (!fields) report(a.path, "no frontmatter block");
    else if (!fields.created) report(a.path, "frontmatter has no created: date");
    for (const line of rawFrontmatter(text)) {
      const field = /^([A-Za-z_]+):\s*(.*)$/.exec(line);
      if (field && badQuoting(field[2].trim())) report(a.path, `frontmatter ${field[1]}: is not valid YAML; inside '…' write each ' as ''`);
    }
    if ((fields && "status" in fields) || prose(text).some((line) => STATUS_LINE.test(line))) {
      report(a.path, "status is written inside the file; the folder is the status");
    }
    if (a.status === "done") {
      const outcome = section(text, "Outcome", /^###\s+Notes\b/i);
      const written = outcome?.some((line) => line.trim() && !line.startsWith("#") && !PLACEHOLDER.test(line.trim()));
      if (!written) report(a.path, "in done/ without a filled ## Outcome");
    }
    byFile.set(a.file, [...(byFile.get(a.file) ?? []), a]);
    if (OPEN.has(a.status)) openBySlug.set(a.slug, [...(openBySlug.get(a.slug) ?? []), a]);
  }
  for (const group of byFile.values()) {
    if (group.length > 1) for (const a of group) report(a.path, `the same file is in ${group.length} folders; move it, never copy it`);
  }
  for (const [slug, group] of openBySlug) {
    if (group.length > 1) for (const a of group) report(a.path, `"${slug}" is open ${group.length} times; one task, one artifact`);
  }
  for (const s of stalePaths(root, artifacts)) {
    problems.push({ path: s.path, about: s.target, line: `${show(root, s.path)}:${s.line}: names ${s.cited}; the artifact is now ${show(root, s.target)}` });
  }

  let shown = problems;
  let scope = artifacts.length;
  if (files.length) {
    const wanted = new Set(files.map((file) => locate(root, file)));
    const known = new Set([...artifacts.map((a) => a.path), ...strays.map((s) => s.path)]);
    for (const file of wanted) if (!known.has(file)) throw new UsageError(`Not an artifact under ${show(root, root)}/: ${file}`);
    shown = problems.filter((p) => wanted.has(p.path) || wanted.has(p.about));
    scope = wanted.size;
  }
  for (const p of shown) console.log(p.line);
  console.log(shown.length ? `${shown.length} problem(s) in ${scope} artifact(s)` : `OK  ${scope} artifact(s)`);
  return shown.length ? 1 : 0;
}

function main(argv) {
  if (argv.includes("--help") || argv.includes("-h")) {
    console.log(HELP);
    return 0;
  }
  const root = findRoot(realpathSync(process.cwd()));
  const [command, ...rest] = argv;
  if (command === "new") return create(root, rest);
  if (command === "check") return check(root, rest);
  if (command === "show") return showCommand(root, rest);
  if (command === "move") return moveCommand(root, rest);
  if (command === "edit") return editCommand(root, rest);
  if (command === "step") return stepCommand(root, rest);
  return list(root, command === "list" ? rest : argv);
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (error) {
  if (!(error instanceof UsageError)) throw error;
  console.error(`${error.message}\nRun with --help for usage.`);
  process.exitCode = 2;
}
