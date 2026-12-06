---
created: 2026-12-06 10:03
created_by: GitHub Copilot
edits:
  - date: 2026-12-06 13:10
    author: GitHub Copilot
  - date: 2026-12-06 14:13
    author: GitHub Copilot
---

## Context

The local LLM standard said "run calls one at a time" as prose only. Nothing enforced it, and a busy server looked like a timeout. The goal: the calling agent makes one call at a time and learns nothing else. The script owns concurrency and fails the call when it cannot serve it.

## Plan

- [x] Name the tiers `standard` (default) and `quick`, and name every tier setting `LOCAL_LLM_<TIER>_<SETTING>`. Add `MAX_PARALLEL` (default 1) and `MAX_QUEUE` (default 5) for each tier. The skill had no users yet, so the old tier and variable names were replaced without a migration.
- [x] Add a step to `AGENTS-init.md` that asks the user whether a local LLM is available, at setup and at retrofit. The answer decides whether `local-llm-delegation` is installed.
- [x] Enforce the limits in `ask.mjs` with a first-in, first-out queue of ticket files and slot lock files, one set per tier. Files of dead processes are deleted.
- [x] Add exit 40, "busy": the queue is full, or the wait for a turn exceeded `LOCAL_LLM_TIMEOUT_SECONDS`. The agent does the work itself or retries, and does not ask the user.
- [x] `--check` prints `parallel`, `running`, and `waiting` per tier. `--help` stays at 25 lines or fewer.
- [x] `SKILL.md` says "make one call at a time" and describes exit 40, and stays at 40 lines or fewer. No `AGENTS.md` change in consumers.
- [x] Update `local-llm.env.example` and `engineering-standards/local-llm/README.md` (exit-code table, queue paragraph, troubleshooting).
- [x] Tests in `ask.test.mjs`: default serialization, a higher limit, independent tiers, dead-slot reclaim, wait timeout (40), full queue (40), arrival order, `--check` stats.
- [x] Quality gates: `node --test engineering-standards/local-llm/ask.test.mjs`, `npx markdownlint-cli2` on changed Markdown.

## Rationale

- The agent carries one rule and one failure code. The limit value never reaches the agent, so raising it is a config change only.
- Exit 40 is separate from exit 20. Exit 20 means "ask the user", and a busy queue is temporary and needs no human.
- A queue holding at most 5 waiting calls bounds the wait, because shell tools in agent harnesses often stop a command after about two minutes.
- Lock and ticket files in the OS temp directory need no dependency and no daemon. A crashed process leaves its file behind, so the script checks whether the owner is alive.
- A section in `AGENTS-template.md` was tried and removed: the rule lives in the skill, and the template stays free of optional-skill content.

---

## Outcome

`ask.mjs` now queues calls per tier first in, first out, with a limit on running calls (default 1) and on waiting calls (default 5). A full queue or a wait over the timeout exits 40. `--check` shows `parallel`, `running`, and `waiting`. `SKILL.md` and `--help` carry the one-line rule and the exit 40 action. Docs, the env example, and 8 new tests are updated.

### Notes

- Two callers that reclaim the same dead file at the same instant can both take it. The limit is a throttle, not a strict guarantee.
- The count covers one machine and one OS user. Two machines against one server do not share a queue.
- The wait for a turn shares `LOCAL_LLM_TIMEOUT_SECONDS` with the server call. A long queue of slow calls can exceed it and exit 40.
- The tier and variable rename breaks any config file written for the old names. This was accepted because nobody used the skill yet.
- `AGENTS-init.md` step 8 is a question to the user, so a one-time unattended run cannot answer it. The agent reports the step as blocked in that case.
