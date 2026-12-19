#!/usr/bin/env node
// Local web board for task-plans artifacts, for a person. plans.mjs is the interface for agents.
// Every action runs plans.mjs as a child process, so the board cannot disagree with the rules.
// The only file read directly is todo/scratch.md, which plans.mjs never opens (see scratchOf).
// Node 18+, no dependencies.
import { createHash, randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const STATUSES = ["todo", "doing", "done"];
const DEFERRED = "deferred";
const NAME = /^\d{4}-\d{2}-\d{2}-\d{4}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;
const CATEGORY = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SELF = realpathSync(fileURLToPath(import.meta.url));
const SCRIPT = join(dirname(SELF), "plans.mjs");
const MAX_BODY = 64 * 1024;
const MAX_SCRATCH = 300;

const HELP = `board.mjs - local web board for the task-plans folders. Node 18+, no dependencies.

Usage:
  node board.mjs [--port N]

Serves 127.0.0.1 only, and prints the one URL that works: the token after # is what lets the
page write. Without it the page reads but cannot change anything. Every action runs plans.mjs
(move, step, edit, check), so the board follows the same rules as the command line.
Close it with Ctrl-C. See plans.mjs --help for the commands behind the buttons.`;

function findRoot(from) {
  for (let dir = from; ; dir = dirname(dir)) {
    const candidate = join(dir, "task-plans");
    if (STATUSES.some((status) => isDir(join(candidate, status)))) return candidate;
    if (dirname(dir) === dir) return null;
  }
}

function isDir(path) {
  return existsSync(path) && statSync(path).isDirectory();
}

// The board names an artifact the way plans.mjs prints it: task-plans/<status>/[<category>/]<name>.md
function parsePath(raw) {
  if (typeof raw !== "string" || raw.length > 300) return null;
  const parts = raw.replace(/^\.?\//, "").split("/");
  if (parts[0] === "task-plans") parts.shift();
  if (parts.length === 2) {
    const [status, file] = parts;
    if (!STATUSES.includes(status) || !NAME.test(file)) return null;
    return { status, category: null, file };
  }
  if (parts.length === 3) {
    const [status, category, file] = parts;
    if (!NAME.test(file)) return null;
    if (status === "todo" && category === DEFERRED) return { status: DEFERRED, category: null, file };
    if (!STATUSES.includes(status) || !CATEGORY.test(category)) return null;
    return { status, category, file };
  }
  return null;
}

function toScriptPath(artifact) {
  const folder = artifact.status === DEFERRED ? "todo/deferred" : `${artifact.status}/${artifact.category}`;
  return `task-plans/${folder}/${artifact.file}`;
}

function shaOf(root, artifact) {
  const folder = artifact.status === DEFERRED ? join(root, "todo", DEFERRED) : join(root, artifact.status, artifact.category);
  const path = join(folder, artifact.file);
  if (!path.startsWith(resolve(root) + sep) || !existsSync(path)) return null;
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function plans(root, args) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: dirname(root), encoding: "utf8" });
  return { code: result.status ?? 1, out: (result.stdout ?? "").trim(), err: (result.stderr ?? "").trim() };
}

function board(root) {
  const result = plans(root, ["list", ...STATUSES, DEFERRED, "--json"]);
  if (result.code !== 0) throw new Error(result.err || result.out || "plans.mjs list failed");
  return JSON.parse(result.out);
}

function categoriesOf(root) {
  const found = new Set();
  for (const status of STATUSES) {
    const dir = join(root, status);
    if (!isDir(dir)) continue;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name !== DEFERRED && CATEGORY.test(entry.name)) found.add(entry.name);
    }
  }
  return [...found].sort();
}

// The points of todo/scratch.md. plans.mjs treats that file as the project's and never reads it,
// so this is the one place the board parses a file itself. A bullet and its indented continuation
// lines make one entry; the file is never written, so a missing or odd one is simply an empty pile.
function scratchOf(root) {
  const path = join(root, "todo", "scratch.md");
  if (!existsSync(path)) return [];
  const entries = [];
  let current = null;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    if (bullet) {
      current = { text: bullet[1].trim() };
      entries.push(current);
    } else if (current && /^\s+\S/.test(line)) {
      current.text += " " + line.trim();
    } else if (/^(#|\S)/.test(line)) {
      current = null;
    }
  }
  // Newest last in the file, newest first on the board: a finding added today is the one a person
  // comes back for, and the cap has to fall on the old end.
  return entries.filter((entry) => entry.text).reverse().slice(0, MAX_SCRATCH);
}

class BadRequest extends Error {}

function readBody(req) {
  return new Promise((finish, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) reject(new BadRequest("Body too large."));
      else chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
        if (body === null || typeof body !== "object" || Array.isArray(body)) throw new Error("not an object");
        finish(body);
      } catch {
        reject(new BadRequest("Body must be a JSON object."));
      }
    });
    req.on("error", reject);
  });
}

// Returns [status, payload] for every write, so the handler only knows how to answer.
function write(root, command, body) {
  const artifact = parsePath(body.path);
  if (!artifact) return [400, { error: "path must be task-plans/<status>/<category>/<name>.md" }];
  const sha = shaOf(root, artifact);
  if (!sha) return [404, { error: `No such artifact: ${body.path}` }];
  if (typeof body.sha !== "string" || body.sha !== sha) {
    return [409, { error: "The file changed since this card was drawn. It was not touched; the board reloaded it." }];
  }
  const args = { move: ["move"], step: ["step"], edit: ["edit"] }[command];
  args.push(toScriptPath(artifact));
  let moved = null;
  if (command === "move") {
    const status = body.status === undefined ? undefined : String(body.status);
    if (!STATUSES.includes(status) && status !== DEFERRED) return [400, { error: `Unknown status: ${body.status}` }];
    args.push(status);
    // deferred/ has no category folders; a page that still holds the card's category means
    // "same place in the later pile", so the category is dropped rather than refused.
    const category = status === DEFERRED ? "" : String(body.category ?? "");
    if (category !== "") {
      if (!CATEGORY.test(category)) return [400, { error: "Category must be lowercase words joined by hyphens." }];
      args.push("--category", category);
    }
    moved = { ...artifact, status, category: status === DEFERRED ? null : category || artifact.category };
  } else if (command === "step") {
    if (!Number.isInteger(body.n) || body.n < 1) return [400, { error: "n must be a Plan item number, from 1." }];
    if (body.state !== "done" && body.state !== "open") return [400, { error: "state must be done or open." }];
    args.push(String(body.n), body.state);
  } else {
    for (const name of ["summary", "issue", "pr"]) {
      if (body[name] === undefined) continue;
      const value = String(body[name] ?? "").trim();
      if (name === "summary" && /[\r\n]/.test(value)) return [400, { error: "summary must be one line." }];
      if (name !== "summary" && value && !/^\d+$/.test(value)) return [400, { error: `${name} must be a number, or empty.` }];
      args.push(`--${name}`, value);
    }
    if (args.length === 2) return [400, { error: "Nothing to change: send summary, issue or pr." }];
  }

  const result = plans(root, args);
  if (result.code === 0 && moved) {
    // The folder decides which rules apply, so a card dropped on done/ is checked there: a missing
    // Outcome is a failure to show now, not a surprise in CI.
    const verdict = plans(root, ["check", toScriptPath(moved)]);
    if (verdict.code !== 0) return [422, { error: [result.out, verdict.out, verdict.err].filter(Boolean).join("\n") }];
  }
  if (result.code === 0) return [200, { out: result.out }];
  if (result.code === 2) return [400, { error: result.err || result.out }];
  return [422, { error: [result.out, result.err].filter(Boolean).join("\n") }];
}

const PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>task-plans</title>
<style>
:root{--bg:#111418;--panel:#181d23;--line:#2a323c;--fg:#e6e6e6;--dim:#9aa7b4;--todo:#4c8dff;--doing:#f0a53c;--done:#5cc98a;--deferred:#9a86c9;--scratch:#c9a86a;--bad:#f26d6d}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,sans-serif}
header{position:sticky;top:0;background:var(--bg);border-bottom:1px solid var(--line);padding:.6rem .8rem;display:flex;gap:.5rem;align-items:center;flex-wrap:wrap;z-index:3}
h1{font-size:1rem;margin:0 .4rem 0 0;font-weight:600}
input,button,select{font:inherit;color:var(--fg);background:var(--panel);border:1px solid var(--line);border-radius:.45rem;padding:.3rem .5rem}
input[type=search]{min-width:10rem;flex:1 1 10rem}
button{cursor:pointer}button:hover{border-color:var(--dim)}
:focus-visible{outline:2px solid var(--todo);outline-offset:1px}
.empty{color:var(--dim);font-size:.82rem;padding:.2rem .3rem}
.meta{display:flex;gap:.4rem;flex-wrap:wrap;font-size:.76rem;color:var(--dim);align-items:center;margin:.2rem 0}
.board{display:flex;gap:.7rem;align-items:flex-start;padding:.7rem;overflow-x:auto}
.col{flex:1 1 16rem;min-width:15rem;background:var(--panel);border:1px solid var(--line);border-radius:.6rem;padding:.5rem}
.col.dragover{outline:2px dashed var(--dim)}
.col>h2{font-size:.8rem;text-transform:uppercase;letter-spacing:.06em;margin:.2rem .3rem .5rem;display:flex;align-items:center;color:var(--dim)}
/* Only a collapsed-by-default column carries a control in its heading, so a heading that cannot
   change state is plain text and never looks clickable. */
.col>h2>button{font:inherit;color:inherit;background:none;border:0;margin:0;padding:.1rem .3rem;display:flex;gap:.4rem;align-items:center;cursor:pointer;border-radius:.35rem}
.col>h2>button:hover{background:#222b34}
.dot{width:.55rem;height:.55rem;border-radius:50%;background:var(--dim);margin-right:.3rem}
[data-status=todo] .dot{background:var(--todo)}[data-status=doing] .dot{background:var(--doing)}[data-status=done] .dot{background:var(--done)}[data-status=deferred] .dot{background:var(--deferred)}[data-status=scratch] .dot{background:var(--scratch)}
.card{background:#1f262e;border:1px solid var(--line);border-left:.22rem solid var(--dim);border-radius:.45rem;padding:.45rem .5rem;margin-bottom:.45rem}
[data-status=todo] .card{border-left-color:var(--todo)}[data-status=doing] .card{border-left-color:var(--doing)}[data-status=done] .card{border-left-color:var(--done)}[data-status=deferred] .card{border-left-color:var(--deferred)}[data-status=scratch] .card{border-left-color:var(--scratch)}
.sum{font-size:.92rem;margin:0 0 .25rem}
/* The summary is the one control on a card: it opens the drawer, which holds every action. A real
   button keeps it reachable by keyboard, so it is styled to read as the card's title, not a box. */
button.sum{display:block;width:100%;text-align:left;font:inherit;color:inherit;background:none;border:0;
padding:0;margin:0 0 .25rem;cursor:pointer}
button.sum:hover{color:#fff}
/* The card itself is a click target that opens the drawer, so it asks for the pointer. */
.card[data-path]{cursor:pointer}
.card.dragging{opacity:.45}
.cat{font-size:.7rem;text-transform:uppercase;letter-spacing:.05em;color:var(--fg);background:#12181e;border:1px solid var(--line);border-radius:1rem;padding:.04rem .42rem}
.note .sum{margin:0}
.acts{display:flex;gap:.3rem;margin-top:.4rem;flex-wrap:wrap;align-items:center}
.acts button,.row button{font-size:.76rem;padding:.16rem .42rem}
/* The target column is the button's label, and the column's own colour says which is which, so the
   row does not repeat "to" on every button. One dim word names what the row is for. */
.mv{font-size:.7rem;text-transform:uppercase;letter-spacing:.05em;color:var(--dim)}
[data-status=todo] .acts [data-to=doing]{border-color:var(--doing)}
[data-status=doing] .acts [data-to=todo]{border-color:var(--todo)}
[data-status=done] .acts [data-to=doing]{border-color:var(--doing)}
[data-status=deferred] .acts [data-to=todo]{border-color:var(--todo)}
#drawer{position:fixed;inset:0 0 0 auto;width:min(46rem,100%);background:#151a20;border-left:1px solid var(--line);transform:translateX(100%);visibility:hidden;transition:transform .16s,visibility .16s;display:flex;flex-direction:column;z-index:5}
#drawer[data-open=true]{transform:none;visibility:visible}
#drawer>div:first-child{display:flex;gap:.4rem;align-items:center;padding:.6rem .8rem;border-bottom:1px solid var(--line);flex-wrap:wrap}
#body{overflow:auto;padding:.8rem;flex:1}
#steps{list-style:none;margin:.3rem 0 1.1rem;padding:0}
#steps li{display:flex;gap:.5rem;align-items:flex-start;padding:.1rem 0}
#steps input{margin-top:.3rem}
.done-step{color:var(--dim);text-decoration:line-through}
pre,code{font-family:ui-monospace,monospace;font-size:.85em}
pre{background:#0d1116;border:1px solid var(--line);border-radius:.4rem;padding:.5rem;overflow:auto}
.md h2{font-size:1rem;margin:1.2rem 0 .3rem;border-bottom:1px solid var(--line);padding-bottom:.15rem}
.md h3{font-size:.92rem;margin:1rem 0 .2rem}
.md ul{padding-left:1.1rem}
.md a{color:var(--todo)}
.row{display:flex;gap:.4rem;align-items:center;flex-wrap:wrap;font-size:.82rem;color:var(--dim);margin-bottom:.5rem}
.row input{flex:1 1 8rem}
h3.lbl{font-size:.8rem;text-transform:uppercase;letter-spacing:.06em;color:var(--dim);margin:.2rem 0 .3rem}
#logbox{margin:0 .7rem .7rem;background:#0d1116;border:1px solid var(--line);border-radius:.6rem}
#logbox summary{padding:.4rem .8rem;font-size:.8rem;text-transform:uppercase;letter-spacing:.06em;color:var(--dim);cursor:pointer}
#log{margin:0;border-top:1px solid var(--line);max-height:35vh;overflow:auto;padding:.5rem .8rem;font-family:ui-monospace,monospace;font-size:.8rem;white-space:pre-wrap}
#toast{position:fixed;left:50%;bottom:1rem;transform:translateX(-50%);background:#232c36;border:1px solid var(--line);border-radius:.5rem;padding:.45rem .8rem;max-width:90vw;display:none;z-index:9;white-space:pre-line}
#toast.bad{border-color:var(--bad)}
.cats{display:flex;gap:.3rem;flex-wrap:wrap;align-items:center}
.chip{font-size:.76rem;padding:.14rem .55rem;border-radius:1rem}
.chip[aria-pressed=true]{border-color:var(--todo);background:#1d2a3a;color:#fff}
.chip i{font-style:normal;color:var(--dim);margin-left:.3rem}
/* A rail column keeps its heading but hides its cards, at every width, so the board stays wide
   for live work. Clicking its heading opens it into a normal column. The sideways title only
   makes sense beside other columns; stacked, a closed rail is a slim full-width bar instead. */
.col.rail{flex:0 0 auto;min-width:0;width:2.7rem;padding:.5rem .3rem;background:#141a20;border-style:dashed}
.col.rail.open{flex:1 1 16rem;min-width:15rem;width:auto;padding:.5rem;background:var(--panel);border-style:solid}
.col.rail:not(.open)>h2{writing-mode:vertical-rl;align-items:center;gap:.7rem;margin:.1rem 0 0;min-height:13rem}
.col.rail:not(.open)>h2 .hint{display:none}
.col.rail:not(.open) .cards{display:none}
@media (max-width:52rem){.board{flex-direction:column}.col{flex:0 0 auto;width:100%}.col .hint{display:none}#drawer{width:100%}
.col.rail:not(.open){flex:0 0 auto;width:100%;padding:.5rem}
.col.rail.open{flex:0 0 auto;width:100%}
.col.rail:not(.open)>h2{writing-mode:horizontal-tb;align-items:center;gap:.4rem;margin:.2rem .3rem;min-height:0}
}
</style></head><body>
<header>
<h1>task-plans</h1>
<input type="search" id="q" placeholder="filter by slug, text or category — / to focus" aria-label="filter">
<nav class=cats id=cats aria-label="category"></nav>
<button id="refresh">reload</button>
<button id="validate">validate</button>
<span class="meta" id="counts"></span>
</header>
<main class="board" id="board"></main>
<details id="logbox"><summary>plans.mjs check</summary><pre id="log"></pre></details>
<aside id="drawer"><div id="dhead"></div><div id="body"></div></aside>
<div id="toast"></div>
<script>
const token=(location.hash.match(/#([0-9a-f]{8,})/)||[])[1]||"";
const COLUMNS=["todo","doing","done","deferred"];
const MOVES={todo:["doing","deferred","done"],doing:["todo","done"],done:["doing","todo"],deferred:["todo"]};
// Order on screen: scratch leads, then live work left to right, and the two quiet columns last.
// The board is read in this order: notes first, then the work, and what is out of the way is at
// the right edge, where a wide board can clip it without hiding anything that is moving.
const RAIL=["scratch","deferred"];
// Narrow by default: their cards are there on demand, but they are not where the work happens.
const COLLAPSED=["done"].concat(RAIL);
// Every status the board draws. scratch has no artifacts and no writes, so it is not in MOVES.
const ALL=["scratch"].concat(COLUMNS);
// Columns the person opened or closed by hand, which beats both defaults until they click again.
let manual=new Map();
// The openness each column last rendered with, so clicking the heading toggles what is on screen.
let opened=new Map();
let data={artifacts:[],categories:[],scratch:[]},current=null,filter="";
let picked=new Set();
const $=id=>document.getElementById(id);
const esc=v=>String(v==null?"":v).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const dateOf=a=>(a.created||a.file.slice(0,10)).replace(/-/g,"/").slice(0,10);
const pill=t=>'<span>'+esc(t)+'</span>';

async function api(path,body){
  const init={headers:{"x-token":token}};
  if(body){init.method="POST";init.headers["content-type"]="application/json";init.body=JSON.stringify(body);}
  const res=await fetch(path,init);
  const payload=await res.json().catch(()=>({}));
  if(!res.ok)throw Object.assign(new Error(payload.error||res.statusText),{status:res.status});
  return payload;
}
function toast(text,bad){const t=$("toast");t.textContent=text;t.className=bad?"bad":"";t.style.display="block";clearTimeout(toast.h);toast.h=setTimeout(()=>{t.style.display="none";},bad?8000:2600);}
function fail(err){
  if(err.status===403)toast("Read-only: open the exact URL the terminal printed, #token included.",true);
  else if(err.status===409){toast(err.message,true);load().catch(()=>{});if(current)openDrawer(current).catch(()=>{});}
  else toast(err.message||String(err),true);
}

function render(){
  const q=filter.toLowerCase();
  const filtering=!!q||picked.size>0;
  const searched=a=>!q||[a.slug,a.summary,a.category,a.path].join(" ").toLowerCase().includes(q);
  // A category chip speaks only about work that has a category. Everything without one, the whole
  // deferred rail above all, stays put when a chip is picked: the chip is not about it.
  const hits=a=>(!picked.size||!a.category||picked.has(a.category))&&searched(a);
  // The card the filter positively asked for. This, not mere visibility, is what opens a column.
  const asked=a=>(a.category&&picked.has(a.category))||(!!q&&searched(a));
  const counts=[];
  $("board").innerHTML=ALL.map(status=>{
    const scratch=status==="scratch", rail=RAIL.includes(status), collapsible=COLLAPSED.includes(status);
    const all=scratch?(data.scratch||[]):data.artifacts.filter(a=>a.status===status);
    const rows=scratch?all.filter(e=>!q||e.text.toLowerCase().includes(q)):all.filter(hits).sort((a,b)=>b.file.localeCompare(a.file));
    if(!scratch)counts.push(status+" "+all.length);
    // Their own click wins; then a filter that asked for something here; else the column's default.
    const mine=manual.get(status);
    const matched=scratch?(q?rows:[]):rows.filter(asked);
    const open=mine!==undefined?mine:matched.length>0||!collapsible;
    opened.set(status,open);
    const shown=open?rows:rows.slice(0,1);
    const n=filtering&&rows.length!==all.length?rows.length+"/"+all.length:String(rows.length);
    const label='<span class=name>'+esc(status)+"</span><span class=n>"+n+"</span>";
    // A control only where clicking changes the screen. A rail hides its whole list, so any card
    // in it is hidden; done shows its first card, so only a second one is worth a control.
    // A column they opened by hand keeps its control whatever the filter does, so the click is undoable.
    const togglable=collapsible&&(manual.has(status)||rows.length>0&&(rail||rows.length>1));
    const hint=!togglable?"":rail?(open?"click to close":"click to open"):(open?"click to hide":"click to show all");
    const head=togglable
      ? '<button type=button data-col='+status+' aria-controls=cards-'+status+' aria-expanded="'+(open?"true":"false")+'">'+
        '<span class=caret aria-hidden=true>'+(open?"\u2212":"+")+"</span>"+label+
        (hint?'<span class=hint aria-hidden=true>'+hint+"</span>":"")+"</button>"
      : label;
    return '<section class="col'+(rail?" rail":"")+(rail&&open?" open":"")+'" data-status='+status+">"+
      "<h2><span class=dot></span>"+head+"</h2>"+
      '<div class=cards id=cards-'+status+">"+(shown.length?shown.map(scratch?scratchCard:card).join(""):'<p class=empty>'+(filtering?"no match":"none")+"</p>")+"</div></section>";
  }).join("");
  $("counts").textContent=counts.join("  |  ")+(token?"":"  (read-only)");
  renderCategories();
}
// The chips come from the folder names in this tree, never from a list written here.
function renderCategories(){
  const cats=data.categories||[];
  for(const c of picked)if(!cats.includes(c))picked.delete(c);
  $("cats").innerHTML=cats.length?cats.map(c=>'<button class=chip data-cat="'+esc(c)+'" aria-pressed='+(picked.has(c)?'"true"':'"false"')+'>'+
    esc(c)+'<i>'+data.artifacts.filter(a=>a.category===c).length+'</i></button>').join("")+'<button class=chip data-cat=all'+(picked.size?"":' aria-pressed=true')+'>all</button>':
    '<span class=empty>no categories yet</span>';
}
function card(a){
  const here=' data-path="'+esc(a.path)+'"';
  const acts=MOVES[a.status].map(t=>'<button data-act=move'+here+' data-to='+t+'>'+t+'</button>').join("");
  const prog=a.stepsTotal?'<span class=prog>'+a.stepsDone+"/"+a.stepsTotal+'</span>':"";
  const cat=a.category?'<b class=cat>'+esc(a.category)+'</b>':"";
  return '<article class=card data-path="'+esc(a.path)+'" data-sha="'+esc(a.sha||"")+'" data-category="'+esc(a.category||"")+'" draggable=true>'+
    '<button class=sum data-act=open'+here+'>'+esc(a.summary||a.slug)+'</button><p class=meta><b>'+esc(a.slug)+'</b>'+cat+pill(dateOf(a))+prog+
    (a.issue?'<span>#'+esc(a.issue)+'</span>':"")+(a.pr?'<span>PR '+esc(a.pr)+'</span>':"")+'</p>'+
    '<div class=acts><span class=mv>move</span>'+acts+"</div></article>";
}
// A scratch point is a note, not tracked work: nothing on it writes, and it is not a drop target.
function scratchCard(entry){
  return '<article class="card note"><p class=sum>'+esc(entry.text)+'</p></article>';
}
async function load(){
  try{data=await api("/api/board");render();}
  catch(err){fail(err);}
}
async function move(path,status,category,sha){
  const body={path,status,sha};
  if(status!=="deferred"&&category)body.category=category;
  // A move that leaves stale paths is exit 1: the file moved and the report is the message.
  let report="";
  try{await api("/api/move",body);}
  catch(err){if(err.status!==422)throw err;report=err.message;}
  toast(report?"moved, but the check failed:\\n"+report:"moved to "+status,!!report);
  close();
  await load();
}

function close(){current=null;$("drawer").dataset.open="false";}
async function openDrawer(path){
  current=path;
  const a=await api("/api/artifact?path="+encodeURIComponent(path));
  $("drawer").dataset.open="true";
  const here=' data-path="'+esc(a.path)+'"';
  $("dhead").innerHTML='<b>'+esc(a.slug)+'</b><span class=meta>'+esc(a.status)+(a.category?"/"+esc(a.category):"")+
    '</span><button data-act=close'+here+'>close</button><button data-act=reload'+here+'>reload</button>';
  const steps=(a.steps||[]).map(s=>'<li><input type=checkbox data-n='+s.n+(s.done?" checked":"")+' aria-label="step '+s.n+'">'+
    (s.done?'<span class=done-step>'+esc(s.text)+'</span>':esc(s.text))+'</li>').join("");
  $("body").innerHTML='<h3 class=lbl>Plan</h3><ul id=steps>'+(steps||'<p class=empty>no checklist items under ## Plan</p>')+'</ul>'+
    '<h3 class=lbl>Fields</h3><div class=row><label for=f-summary>summary</label><input id=f-summary value="'+esc(a.summary||"")+'"></div>'+
    '<div class=row><label for=f-issue>issue</label><input id=f-issue size=6 value="'+esc(a.issue||"")+'">'+
    '<label for=f-pr>pr</label><input id=f-pr size=6 value="'+esc(a.pr||"")+'"><button data-act=save'+here+'>save fields</button></div>'+
    '<h3 class=lbl>Move</h3><div class=row id=moves></div>'+
    '<h3 class=lbl>File</h3><p class=meta>'+esc(a.path)+'</p><div class=md>'+md(stripFront(a.content||""))+'</div>';
  $("body").dataset.sha=a.sha;
  const cardEl=document.querySelector(".card[data-path='"+cssEscape(path)+"']");
  const own=cardEl?cardEl.dataset.category:(a.category||"");
  const cats=(data.categories||[]).slice();
  if(own&&!cats.includes(own))cats.unshift(own);
  const pick=cats.length?'<label>category</label><select id=to-category>'+cats.map(c=>'<option'+(c===own?" selected":"")+'>'+esc(c)+'</option>').join("")+'</select>':"";
  $("moves").innerHTML=pick+MOVES[a.status].map(s=>'<button data-act=move data-path="'+esc(a.path)+'" data-to='+s+'>to '+s+'</button>').join("");
}
function cssEscape(value){return (window.CSS&&CSS.escape)?CSS.escape(value):value.replace(/[^\\w-]/g,"\\\\$&");}

async function run(act,el){
  const path=el.dataset.path;
  if(!path)return;
  if(act==="close")return close();
  if(act==="open")return openDrawer(path);
  if(act==="reload")return openDrawer(path);
  if(act==="move"){
    const cardEl=document.querySelector(".card[data-path='"+cssEscape(path)+"']");
    const drawer=el.closest("#body");
    const select=drawer&&$("to-category");
    const category=select?select.value:(cardEl?cardEl.dataset.category:categoryOf(path));
    const sha=drawer?$("body").dataset.sha:shaOf(cardEl);
    await move(path,el.dataset.to,category,sha);
    return;
  }
  if(act==="save"){
    await api("/api/edit",{path,sha:$("body").dataset.sha,summary:$("f-summary").value,issue:$("f-issue").value,pr:$("f-pr").value});
    toast("fields saved");
    await openDrawer(path);
    await load();
  }
}
function shaOf(cardEl){return cardEl?cardEl.dataset.sha||"":"";}
function categoryOf(path){const a=data.artifacts.find(x=>x.path===path);return a&&a.category?a.category:"";}

document.addEventListener("click",e=>{
  const chip=e.target.closest("#cats .chip");
  if(chip){
    if(chip.dataset.cat==="all")picked.clear();
    else picked.has(chip.dataset.cat)?picked.delete(chip.dataset.cat):picked.add(chip.dataset.cat);
    return render();
  }
  const head=e.target.closest("button[data-col]");
  if(head){const c=head.dataset.col;manual.set(c,!opened.get(c));return render();}
  const el=e.target.closest("button[data-act]");
  if(!el){
    // Clicking anywhere else on a card opens it, as it does on a board. The buttons above are the
    // exceptions; a scratch card has no path, so it never opens.
    const cardEl=e.target.closest(".card[data-path]");
    if(cardEl)run("open",cardEl).catch(fail);
    return;
  }
  run(el.dataset.act,el).catch(fail);
});
document.addEventListener("change",async e=>{
  const box=e.target.closest("#steps input[type=checkbox]");
  if(!box)return;
  try{
    await api("/api/step",{path:current,n:Number(box.dataset.n),state:box.checked?"done":"open",sha:$("body").dataset.sha});
    await openDrawer(current);
    await load();
  }catch(err){box.checked=!box.checked;fail(err);}
});
$("q").addEventListener("input",e=>{filter=e.target.value.trim();render();});
// "/" reaches the filter from anywhere, and Escape steps back out one level: the drawer first,
// then the filter. Two handlers would both fire on Escape, clearing the filter while the drawer
// was still closing, so the stepping lives in one place. It does not ask where the focus is:
// clicking a card moves the focus, and the board is still showing what they asked to hide.
document.addEventListener("keydown",e=>{
  if(e.key==="/"&&!/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName||"")){e.preventDefault();$("q").focus();}
  if(e.key!=="Escape")return;
  if($("drawer").dataset.open==="true")return close();
  if(filter||picked.size){filter="";picked.clear();$("q").value="";render();}
});
$("refresh").addEventListener("click",()=>load().catch(fail));
$("validate").addEventListener("click",async()=>{
  try{
    const r=await api("/api/check",{});
    $("log").textContent=r.out||(r.ok?"no problems":"");
    $("logbox").open=true;
    toast(r.ok?"plans.mjs check: no problems":"plans.mjs check: problems found",!r.ok);
  }catch(err){fail(err);}
});
document.addEventListener("dragstart",e=>{const c=e.target.closest(".card");if(c&&c.dataset.path){e.dataTransfer.setData("text/plain",c.dataset.path);c.classList.add("dragging");}});
document.addEventListener("dragend",e=>{const c=e.target.closest(".card");if(c)c.classList.remove("dragging");});
function dropTarget(e){const col=e.target.closest(".col");return col&&col.dataset.status!=="scratch"?col:null;}
document.addEventListener("dragover",e=>{const col=dropTarget(e);if(col){e.preventDefault();col.classList.add("dragover");}});
document.addEventListener("dragleave",e=>{const c=e.target.closest(".col");if(c)c.classList.remove("dragover");});
document.addEventListener("drop",async e=>{
  const col=dropTarget(e);
  if(!col)return;
  e.preventDefault();
  col.classList.remove("dragover");
  const path=e.dataTransfer.getData("text/plain");
  if(!path)return;
  const cardEl=document.querySelector(".card[data-path='"+cssEscape(path)+"']");
  try{await move(path,col.dataset.status,cardEl?cardEl.dataset.category:"",shaOf(cardEl));}
  catch(err){fail(err);}
});

// The Fields row above already holds summary, issue and pr, so the preview starts at the prose.
function stripFront(text){
  const m=/^---\\r?\\n[\\s\\S]*?\\r?\\n---[ \\t]*(\\r?\\n|$)/.exec(text);
  return m?text.slice(m[0].length):text;
}
function md(src){
  const out=[];let fence=null;
  for(const line of String(src).split("\\n")){
    const f=/^\\s*([\\x60]{3,}|~{3,})/.exec(line);
    if(fence){
      if(f&&f[1][0]===fence[0]&&f[1].length>=fence.length){fence=null;out.push("</code></pre>");}
      else out.push(esc(line)+"\\n");
      continue;
    }
    if(f){fence=f[1];out.push("<pre><code>");continue;}
    const h=/^(#{1,4})\\s+(.*)$/.exec(line);
    if(h){const n=h[1].length;out.push("<h"+n+">"+inline(h[2])+"</h"+n+">");continue;}
    const li=/^\\s*[-*]\\s+(?:\\[[ xX]\\]\\s*)?(.*)$/.exec(line);
    if(li){out.push("<li>"+inline(li[1])+"</li>");continue;}
    if(/^\\s*(?:---|\\*\\*\\*|___)\\s*$/.test(line)){out.push("<hr>");continue;}
    out.push(line.trim()?"<p>"+inline(line)+"</p>":"");
  }
  if(fence)out.push("</code></pre>");
  return out.join("");
}
function inline(text){
  let s=esc(text);
  s=s.replace(/\\x60([^\\x60]+)\\x60/g,"<code>$1</code>");
  s=s.replace(/\\*\\*([^*]+)\\*\\*/g,"<b>$1</b>");
  s=s.replace(/\\[([^\\]]+)\\]\\(([^)\\s]+)\\)/g,link);
  return s;
}
// The board serves no files, so a relative link is shown as text; navigating to it would
// leave the board and lose the #token that makes the page writable.
function link(whole,label,href){
  return /^https?:\\/\\//i.test(href)?'<a href="'+href+'" target="_blank" rel="noopener noreferrer">'+label+'</a>':
    '<span>'+label+'</span> <code>'+href+'</code>';
}
load();
</script></body></html>`;

function send(res, status, payload, type = "application/json") {
  const body = type === "application/json" ? JSON.stringify(payload) : payload;
  res.writeHead(status, {
    "content-type": `${type}; charset=utf-8`,
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(body);
}

function createApp(root, token) {
  // Only the machine may talk to this server, and the token in the URL fragment is what lets a
  // page write: a cross-site fetch cannot read the fragment, so it cannot forge the header.
  // Reading needs no token, which is what makes the URL without the fragment a read-only board.
  // A browser still stops another site from reading a response, because this one names no origin.
  const loopback = (req) => /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(req.headers.host ?? "");
  const writable = (req) => loopback(req) && req.headers["x-token"] === token;

  return async function handle(req, res) {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/") return send(res, 200, PAGE, "text/html");
    if (!loopback(req)) return send(res, 403, { error: "This board answers 127.0.0.1 only." });

    try {
      if (req.method === "GET" && url.pathname === "/api/board") {
        return send(res, 200, { artifacts: board(root), categories: categoriesOf(root), scratch: scratchOf(root) });
      }
      if (req.method === "GET" && url.pathname === "/api/artifact") {
        const artifact = parsePath(url.searchParams.get("path") ?? "");
        if (!artifact) return send(res, 400, { error: "path must be task-plans/<status>/<category>/<name>.md" });
        if (!shaOf(root, artifact)) return send(res, 404, { error: `No such artifact: ${artifact.file}` });
        const result = plans(root, ["show", toScriptPath(artifact)]);
        if (result.code === 2) return send(res, 400, { error: result.err });
        if (result.code !== 0) return send(res, 404, { error: result.out || result.err });
        return send(res, 200, JSON.parse(result.out));
      }
      if (req.method === "POST" && url.pathname === "/api/check") {
        if (!writable(req)) return send(res, 403, { error: "Read-only: this URL has no token. Open the URL the terminal printed." });
        const result = plans(root, ["check"]);
        return send(res, 200, { ok: result.code === 0, out: [result.out, result.err].filter(Boolean).join("\n") });
      }
      if (req.method === "POST" && ["/api/move", "/api/step", "/api/edit"].includes(url.pathname)) {
        if (!writable(req)) return send(res, 403, { error: "Read-only: this URL has no token. Open the URL the terminal printed." });
        const [status, payload] = write(root, url.pathname.slice(5), await readBody(req));
        return send(res, status, payload);
      }
      return send(res, 404, { error: "Unknown endpoint." });
    } catch (error) {
      return send(res, error instanceof BadRequest ? 400 : 500, { error: error.message });
    }
  };
}

function main(argv) {
  if (argv.includes("--help") || argv.includes("-h")) {
    console.log(HELP);
    return 0;
  }
  let port = 8765;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--port") {
      port = Number(argv[++i]);
      if (!Number.isInteger(port) || port < 0 || port > 65535) {
        console.error("--port needs a number between 0 and 65535; 0 lets the system choose one.");
        return 2;
      }
    } else {
      console.error(`Unknown option: ${argv[i]}\nRun with --help for usage.`);
      return 2;
    }
  }
  const root = findRoot(realpathSync(process.cwd()));
  if (!root) {
    console.error("No task-plans/ folder with todo/, doing/ or done/ in this directory or any parent.");
    return 2;
  }
  const token = randomBytes(16).toString("hex");
  const server = createServer(createApp(root, token));
  server.on("error", (error) => {
    console.error(error.code === "EADDRINUSE" ? `Port ${port} is in use. Start with --port N.` : error.message);
    process.exitCode = 1;
  });
  server.listen(port, "127.0.0.1", () => {
    console.log(`task-plans board for ${root}`);
    console.log(`open  http://127.0.0.1:${server.address().port}/#${token}`);
    console.log("Ctrl-C to stop.");
  });
  process.on("SIGINT", () => {
    server.close(() => process.exit(0));
  });
  return 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === SELF) {
  process.exitCode = main(process.argv.slice(2));
}

export { createApp, findRoot, parsePath, toScriptPath };
