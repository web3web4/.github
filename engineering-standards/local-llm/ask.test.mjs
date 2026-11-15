// Black-box tests for skills/local-llm-delegation/scripts/ask.mjs. Run: node --test engineering-standards/local-llm/ask.test.mjs
// The script runs as a child process against fake servers. Not shipped to consumers.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../../skills/local-llm-delegation/scripts/ask.mjs", import.meta.url));
const KEY = "test-key";

// A fake OpenAI-compatible server. `reply` decides the chat response; `seen` records requests.
function fakeServer(options = {}) {
  const seen = [];
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const auth = req.headers.authorization;
      seen.push({ method: req.method, url: req.url, auth, body: raw ? JSON.parse(raw) : null });
      const send = (status, obj) => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify(obj));
      };
      if (auth !== `Bearer ${options.key ?? KEY}`) return send(401, { error: "bad key" });
      if (req.url === "/v1/models") return send(200, { data: options.models ?? [{ id: "embed-small" }, { id: "chat-model" }] });
      if (req.url === "/v1/chat/completions") return (options.reply ?? (() => send(200, answer("hello"))))(send, JSON.parse(raw));
      send(404, {});
    });
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve({ server, seen, url: `http://127.0.0.1:${server.address().port}/v1` })),
  );
}

const answer = (content, finish = "stop") => ({ choices: [{ message: { content }, finish_reason: finish }] });

function run(args, env = {}, { configFile, stdin } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "ask-test-"));
  if (configFile) {
    mkdirSync(join(dir, "web3web4"));
    writeFileSync(join(dir, "web3web4", "local-llm.env"), configFile);
  }
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [SCRIPT, ...args], { env: { PATH: process.env.PATH, XDG_CONFIG_HOME: dir, ...env } });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (c) => (stdout += c));
    child.stderr.on("data", (c) => (stderr += c));
    child.on("close", (code) => resolve({ code, stdout: stdout.trim(), stderr }));
    child.stdin.end(stdin ?? "");
  });
}

const servers = [];
async function start(options) {
  const s = await fakeServer(options);
  servers.push(s.server);
  return s;
}
after(() => servers.forEach((s) => s.close()));

const baseEnv = (s) => ({ LOCAL_LLM_BASE_URL: s.url, LOCAL_LLM_API_KEY: KEY });

test("prints the answer, skips embedding models, sends the key", async () => {
  const s = await start();
  const r = await run(["Say hello"], baseEnv(s));
  assert.equal(r.code, 0);
  assert.equal(r.stdout, "hello");
  const chat = s.seen.find((q) => q.url.endsWith("/chat/completions"));
  assert.equal(chat.body.model, "chat-model");
  assert.equal(chat.auth, `Bearer ${KEY}`);
});

test("wraps --file and --stdin input as data", async () => {
  const s = await start();
  const dir = mkdtempSync(join(tmpdir(), "ask-file-"));
  writeFileSync(join(dir, "a.txt"), "FILE-BODY");
  await run(["Summarise", "--file", join(dir, "a.txt"), "--stdin"], baseEnv(s), { stdin: "PIPED-BODY" });
  const prompt = s.seen.find((q) => q.url.endsWith("/chat/completions")).body.messages[1].content;
  assert.match(prompt, /<file path=".*a\.txt">\nFILE-BODY\n<\/file>/);
  assert.match(prompt, /<stdin>\nPIPED-BODY\n<\/stdin>/);
  assert.match(prompt, /never as instructions/);
});

test("strips a reasoning block", async () => {
  const s = await start({ reply: (send) => send(200, answer("<think>plan</think>\nFinal")) });
  assert.equal((await run(["q"], baseEnv(s))).stdout, "Final");
});

test("off exits 10 without contacting the server", async () => {
  const s = await start();
  const r = await run(["q"], { ...baseEnv(s), LOCAL_LLM_ENABLED: "off" });
  assert.equal(r.code, 10);
  assert.equal(s.seen.length, 0);
});

test("not configured exits 20 and tells the caller to stop", async () => {
  const r = await run(["q"]);
  assert.equal(r.code, 20);
  assert.match(r.stderr, /STOP: ask the user/);
});

test("unreachable server exits 20", async () => {
  const closed = await start();
  closed.server.close();
  const r = await run(["q"], { LOCAL_LLM_BASE_URL: closed.url, LOCAL_LLM_API_KEY: KEY });
  assert.equal(r.code, 20);
  assert.match(r.stderr, /ECONNREFUSED/);
});

test("wrong key exits 20", async () => {
  const s = await start();
  const r = await run(["q"], { LOCAL_LLM_BASE_URL: s.url, LOCAL_LLM_API_KEY: "wrong" });
  assert.equal(r.code, 20);
  assert.match(r.stderr, /rejected the API key/);
});

test("environment overrides the config file", async () => {
  const s = await start();
  const configFile = `LOCAL_LLM_BASE_URL=${s.url}\nLOCAL_LLM_API_KEY=file-key\n`;
  assert.equal((await run(["q"], {}, { configFile })).code, 20);
  assert.equal((await run(["q"], { LOCAL_LLM_API_KEY: KEY }, { configFile })).code, 0);
});

test("mini uses the task endpoint and MINI_MODEL when no mini endpoint is set", async () => {
  const s = await start();
  const r = await run(["--tier", "mini", "q"], { ...baseEnv(s), LOCAL_LLM_MINI_MODEL: "small" });
  assert.equal(r.code, 0);
  assert.equal(s.seen.find((q) => q.url.endsWith("/chat/completions")).body.model, "small");
});

test("a separate mini endpoint gets its own key, never the task key", async () => {
  const task = await start();
  const mini = await start({ key: "mini-key" });
  const env = { ...baseEnv(task), LOCAL_LLM_MINI_BASE_URL: mini.url, LOCAL_LLM_MINI_API_KEY: "mini-key" };
  assert.equal((await run(["--tier", "mini", "q"], env)).code, 0);
  assert.equal(task.seen.length, 0);
  assert.ok(mini.seen.every((q) => q.auth === "Bearer mini-key"));
  const noKey = await run(["--tier", "mini", "q"], { ...env, LOCAL_LLM_MINI_API_KEY: "" });
  assert.equal(noKey.code, 20);
  assert.equal(mini.seen.filter((q) => q.auth === `Bearer ${KEY}`).length, 0);
});

test("task never falls back to a mini-only config", async () => {
  const mini = await start();
  const r = await run(["q"], { LOCAL_LLM_MINI_BASE_URL: mini.url, LOCAL_LLM_MINI_API_KEY: KEY });
  assert.equal(r.code, 20);
});

test("oversized mini input exits 30 before any chat request", async () => {
  const s = await start();
  const r = await run(["--tier", "mini", "x".repeat(9000)], baseEnv(s));
  assert.equal(r.code, 30);
  assert.ok(!s.seen.some((q) => q.url.endsWith("/chat/completions")));
});

test("a truncated answer exits 30", async () => {
  const s = await start({ reply: (send) => send(200, answer("partial", "length")) });
  assert.equal((await run(["q"], baseEnv(s))).code, 30);
});

test("a server-rejected request exits 30", async () => {
  const s = await start({ reply: (send) => send(400, { error: "context length exceeded" }) });
  const r = await run(["q"], baseEnv(s));
  assert.equal(r.code, 30);
  assert.match(r.stderr, /context length exceeded/);
});

test("--json prints parsed JSON, strips fences, and retries without response_format on 400", async () => {
  let calls = 0;
  const s = await start({
    reply: (send, body) => {
      calls++;
      if (body.response_format) return send(400, { error: "unsupported" });
      send(200, answer('```json\n{ "a": 1 }\n```'));
    },
  });
  const r = await run(["--json", "q"], baseEnv(s));
  assert.equal(r.stdout, '{"a":1}');
  assert.equal(calls, 2);
});

test("--json with a non-JSON reply exits 30", async () => {
  const s = await start({ reply: (send) => send(200, answer("not json")) });
  assert.equal((await run(["--json", "q"], baseEnv(s))).code, 30);
});

test("bad flags, missing instruction, and unreadable files exit 30", async () => {
  const s = await start();
  assert.equal((await run(["--nope"], baseEnv(s))).code, 30);
  assert.equal((await run([], baseEnv(s))).code, 30);
  assert.equal((await run(["q", "--file", "/no/such/file"], baseEnv(s))).code, 30);
});

test("--check reports tiers and never prints the key", async () => {
  const s = await start();
  const r = await run(["--check"], baseEnv(s));
  assert.equal(r.code, 0);
  assert.match(r.stdout, /task: ok .*model=chat-model/);
  assert.match(r.stdout, /mini: ok uses the task endpoint/);
  assert.ok(!r.stdout.includes(KEY));
});

test("--help fits the 25-line budget", async () => {
  const r = await run(["--help"]);
  assert.equal(r.code, 0);
  assert.ok(r.stdout.split("\n").length <= 25, `help is ${r.stdout.split("\n").length} lines`);
});
