#!/usr/bin/env node
// The task-plans kanban as a local web page, for people. plans.mjs is the interface for agents.
// Every request calls the same functions as plans.mjs (lib/ops.mjs), so the page cannot disagree
// with the command line. Node 18+, no dependencies.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { exitCodeOf } from "./lib/errors.mjs";
import * as ops from "./lib/ops.mjs";
import { findRoot } from "./lib/tree.mjs";

const SELF = realpathSync(fileURLToPath(import.meta.url));
const ASSETS = join(dirname(SELF), "board");
// The only files the server sends: its own page. Nothing from the repository is ever served.
const FILES = {
  "/": ["index.html", "text/html"],
  "/board.css": ["board.css", "text/css"],
  "/app.mjs": ["app.mjs", "text/javascript"],
  "/view.mjs": ["view.mjs", "text/javascript"],
};
const MAX_BODY = 2 * 1024 * 1024;
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

const HELP = `board.mjs - the task-plans kanban as a local web page. Node 18+, no dependencies.

Usage:
  node board.mjs [--port N] [--wip N] [--name NAME]

Serves 127.0.0.1 only and prints the one URL that can write: the token after # is what lets
the page change anything. Without it the page is read-only. Every action calls the same
functions as plans.mjs, so the board follows the same rules as the command line.

  --port N     port to listen on (default 8765; 0 lets the system choose)
  --wip N      work-in-progress limit for doing/; the column turns red above it
  --name NAME  who the board records as --by for new cards and moves
               (default: git config user.name, else "person")

The page follows changes on disk by itself. Close it with Ctrl-C.`;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const STATUS_OF = { 1: 422, 2: 400, 3: 409 };

function readBody(req) {
  return new Promise((finish, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) reject(new HttpError(413, "Body too large."));
      else chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
        if (body === null || typeof body !== "object" || Array.isArray(body)) throw new Error("not an object");
        finish(body);
      } catch {
        reject(new HttpError(400, "Body must be a JSON object."));
      }
    });
    req.on("error", reject);
  });
}

// The page's values are checked for their type here; the rules about them live in ops.
function pick(body, spec) {
  const out = {};
  for (const [name, type] of Object.entries(spec)) {
    const value = body[name];
    const kind = type.replace("?", "");
    if (value === undefined || value === null) {
      if (!type.endsWith("?")) throw new HttpError(400, `${name} is required.`);
      continue;
    }
    const ok = kind === "int" ? Number.isInteger(value) : typeof value === kind;
    if (!ok) throw new HttpError(400, `${name} must be ${kind === "int" ? "a whole number" : `a ${kind}`}.`);
    out[name] = value;
  }
  return out;
}

function routes(root, { wip, name: by }) {
  return {
    "GET /api/board": () => ({
      cards: ops.cards(root),
      categories: ops.categories(root),
      notes: ops.notes(root),
      version: ops.version(root),
      wip,
      by,
    }),
    "GET /api/version": () => ({ version: ops.version(root) }),
    "GET /api/card": (q) => ops.show(root, q.get("path") ?? ""),
    "GET /api/stats": (q) => ops.stats(root, { days: q.has("days") ? Number(q.get("days")) : 30 }),
    "GET /api/check": () => ops.check(root),
    "POST /api/new": (b) => {
      const p = pick(b, { category: "string", summary: "string", slug: "string?", priority: "string?", status: "string?", context: "string?" });
      return ops.create(root, { ...p, slug: p.slug || ops.slugify(p.summary), by });
    },
    "POST /api/move": (b) => {
      const p = pick(b, { path: "string", status: "string", category: "string?", before: "string?", after: "string?" });
      return ops.move(root, { ref: p.path, status: p.status, category: p.category, before: p.before, after: p.after, by });
    },
    "POST /api/order": (b) => {
      const p = pick(b, { path: "string", before: "string?", after: "string?", top: "boolean?", bottom: "boolean?" });
      return ops.order(root, { ref: p.path, before: p.before, after: p.after, top: p.top, bottom: p.bottom });
    },
    "POST /api/set": (b) => {
      const p = pick(b, { path: "string", priority: "string?", owner: "string?", reviewer: "string?", blocked: "string?", depends: "string?" });
      return ops.set(root, { ref: p.path, priority: p.priority, owner: p.owner, reviewer: p.reviewer, blocked: p.blocked, depends: p.depends });
    },
    "POST /api/edit": (b) => {
      const { path, sha, ...fields } = pick(b, { path: "string", sha: "string", summary: "string?", issue: "string?", pr: "string?" });
      return ops.edit(root, { ref: path, sha, fields });
    },
    "POST /api/step": (b) => {
      const p = pick(b, { path: "string", sha: "string", n: "int", state: "string" });
      return ops.step(root, { ref: p.path, sha: p.sha, n: p.n, state: p.state });
    },
    "POST /api/plan": (b) => {
      const p = pick(b, { path: "string", sha: "string", text: "string" });
      return ops.addPlanItem(root, { ref: p.path, sha: p.sha, text: p.text });
    },
    "POST /api/write": (b) => {
      const p = pick(b, { path: "string", sha: "string", content: "string" });
      return ops.write(root, { ref: p.path, sha: p.sha, content: p.content });
    },
    "POST /api/notes/add": (b) => ops.noteAdd(root, pick(b, { text: "string" })),
    "POST /api/notes/drop": (b) => ops.noteDrop(root, pick(b, { n: "int", sha: "string" })),
    "POST /api/notes/promote": (b) => {
      const p = pick(b, { n: "int", sha: "string", category: "string", summary: "string?", slug: "string?", priority: "string?", context: "string?" });
      return ops.notePromote(root, { ...p, by });
    },
  };
}

function send(res, status, payload, type = "application/json") {
  const body = type === "application/json" ? JSON.stringify(payload) : payload;
  res.writeHead(status, {
    "content-type": `${type}; charset=utf-8`,
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "content-security-policy": POLICY,
    "referrer-policy": "no-referrer",
  });
  res.end(body);
}

/**
 * The request handler. Only the machine may talk to it, and only a request carrying the token
 * may write: the token sits in the URL fragment, which another site cannot read, so a cross-site
 * request cannot forge the header. Reading needs no token, which makes the bare URL read-only.
 */
export function createApp(root, { token, wip = null, name = "person" } = {}) {
  const table = routes(root, { wip, name });
  const loopback = (req) => /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(req.headers.host ?? "");
  return async function handle(req, res) {
    const url = new URL(req.url, "http://localhost");
    if (!loopback(req)) return send(res, 403, { error: "This board answers 127.0.0.1 only." });
    const asset = req.method === "GET" && FILES[url.pathname];
    if (asset) return send(res, 200, readFileSync(join(ASSETS, asset[0]), "utf8"), asset[1]);
    const handler = table[`${req.method} ${url.pathname}`];
    if (!handler) return send(res, 404, { error: "Unknown endpoint." });
    if (req.method === "POST" && (!token || req.headers["x-token"] !== token)) {
      return send(res, 403, { error: "Read-only: this URL has no token. Open the URL the terminal printed." });
    }
    try {
      const input = req.method === "POST" ? await readBody(req) : url.searchParams;
      return send(res, 200, handler(input) ?? {});
    } catch (error) {
      if (error instanceof HttpError) return send(res, error.status, { error: error.message });
      const code = exitCodeOf(error);
      return send(res, code === null ? 500 : STATUS_OF[code], { error: error.message });
    }
  };
}

function gitName(cwd) {
  const result = spawnSync("git", ["config", "user.name"], { cwd, encoding: "utf8" });
  return result.status === 0 && result.stdout.trim() ? result.stdout.trim() : null;
}

function parseArgs(argv) {
  const options = { port: 8765, wip: null, name: null };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const value = argv[++i];
    if (flag === "--port") {
      options.port = Number(value);
      if (!Number.isInteger(options.port) || options.port < 0 || options.port > 65535) {
        throw new Error("--port needs a number between 0 and 65535; 0 lets the system choose one.");
      }
    } else if (flag === "--wip") {
      options.wip = Number(value);
      if (!Number.isInteger(options.wip) || options.wip < 1) throw new Error("--wip needs a positive whole number.");
    } else if (flag === "--name") {
      if (!value || !value.trim()) throw new Error("--name needs a value.");
      options.name = value.trim();
    } else {
      throw new Error(`Unknown option: ${flag}\nRun with --help for usage.`);
    }
  }
  return options;
}

function main(argv) {
  if (argv.includes("--help") || argv.includes("-h")) {
    console.log(HELP);
    return 0;
  }
  let options;
  let root;
  try {
    options = parseArgs(argv);
    root = findRoot(realpathSync(process.cwd()));
  } catch (error) {
    console.error(error.message);
    return 2;
  }
  const token = randomBytes(16).toString("hex");
  const name = options.name ?? gitName(dirname(root)) ?? "person";
  const server = createServer(createApp(root, { token, wip: options.wip, name }));
  server.on("error", (error) => {
    console.error(error.code === "EADDRINUSE" ? `Port ${options.port} is in use. Start with --port N.` : error.message);
    process.exitCode = 1;
  });
  server.listen(options.port, "127.0.0.1", () => {
    console.log(`task-plans board for ${root}, acting as "${name}"`);
    console.log(`open  http://127.0.0.1:${server.address().port}/#${token}`);
    console.log("Ctrl-C to stop.");
  });
  process.on("SIGINT", () => server.close(() => process.exit(0)));
  return 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === SELF) {
  process.exitCode = main(process.argv.slice(2));
}
