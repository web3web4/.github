# Local LLM for Sub-Tasks

AI agents send bulk and mechanical sub-tasks to the company's free local LLM instead of spending paid-model effort on them. One script does the call, and a skill tells the agent when to use it and how far to trust the answer. This page is for people: how to set it up, what the rules are and why, and how to change it. Agents do not need to read it.

## Setup

1. Copy [`local-llm.env.example`](local-llm.env.example) to `~/.config/web3web4/local-llm.env` and run `chmod 600` on the copy. Fill in the endpoint and key your team gave you. The file lives outside every repository so it cannot be committed, and it works for every repository on the machine. A variable set in the environment overrides the same variable in the file.
2. Install the skill in each repository that should use it. Skip any repository that must not send work to the local LLM.

   ```bash
   npx skills add web3web4/.github --skill local-llm-delegation --copy -a github-copilot -y
   ```

   Commit `.agents/skills/` and `skills-lock.json`. The skill is not part of the default adoption set, so a repository opts in by running this command.
3. Check the setup:

   ```bash
   node .agents/skills/local-llm-delegation/scripts/ask.mjs --check
   ```

   It prints the host, the model, and whether each tier is reachable. It never prints the key. If the config file is missing or the server is down, it says which.
4. Add this block to the repository's `AGENTS.md`. Name any data that must not go to the local LLM in place of `nothing`.

   ```text
   ## Local LLM

   For bulk or mechanical sub-tasks, use the local-llm-delegation skill. Usage:
   node .agents/skills/local-llm-delegation/scripts/ask.mjs --help
   Output is an unverified draft. Not allowed to go to the local LLM: nothing.
   ```

   Why the block exists: an agent spawned for one task reads `AGENTS.md` but may never load the skill. The block gives it the one command that explains the rest. The "one call at a time" rule is in `--help` and `SKILL.md`, so the block does not repeat it.

## Tiers

- **`standard`** (default): one self-contained sub-task with large input and a longer answer. Summarise a document, review a diff, restructure notes, draft options.
- **`quick`**: one-step mechanical work on small input, answered with a label, yes or no, short JSON, or a one-line rewrite. Classify, extract fields, normalise a value.

`quick` exists so that cheap work can go to a small, fast model when the team has one. Without a separate `quick` endpoint, `quick` calls use the `standard` endpoint, and `LOCAL_LLM_QUICK_MODEL` can pick another model there. `standard` never falls back to `quick`, because a weaker model must not quietly take a bigger job. The `standard` key is never sent to a separate `quick` endpoint, because that would hand a credential to another host.

The `quick` tier refuses input over 8000 characters with exit code 30. This stops a small model from receiving work it will do badly.

## Configuration

Names are in [`local-llm.env.example`](local-llm.env.example). Every setting of a tier is named `LOCAL_LLM_<TIER>_<SETTING>`, for example `LOCAL_LLM_STANDARD_BASE_URL` or `LOCAL_LLM_QUICK_MAX_PARALLEL`. Only `LOCAL_LLM_STANDARD_BASE_URL` and `LOCAL_LLM_STANDARD_API_KEY` are required. `LOCAL_LLM_STANDARD_MODEL` defaults to `AUTODETECT`, which uses the first model the server lists that is not an embedding model. Set it explicitly when the server loads several chat models. Two settings apply to every tier and have no tier in the name: `LOCAL_LLM_ENABLED` and `LOCAL_LLM_TIMEOUT_SECONDS`.

The variable names are a public interface once a team uses them: every member's file holds them. Add new names. Do not rename or remove one without a stated migration.

`LOCAL_LLM_ENABLED=off` switches the local LLM off for the machine. `LOCAL_LLM_STANDARD_ENABLED` and `LOCAL_LLM_QUICK_ENABLED` override it for one tier. Off means agents do not use it and do not ask about it. Set it in CI, where nobody can answer a question.

## What the agent does

The script's exit code is the contract. The agent branches on the code and never parses text.

| Exit | Meaning                                                                | Agent action                                                                 |
| ---- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 0    | Answer on stdout                                                       | Treat it as an unverified draft.                                             |
| 10   | Switched off                                                           | Do the work itself. Do not ask.                                              |
| 20   | Not configured, unreachable, timed out, or the key was rejected        | Stop and ask the user. Never fall back silently.                             |
| 30   | The request cannot be served: too large, truncated, rejected, bad JSON | Shrink or split the input, or change tier. Do not ask the user.              |
| 40   | Busy: the queue is full, or the wait for a turn took too long          | Do the work itself, or retry later. Do not ask the user.                     |

On exit 20 the user chooses: fix the server or config, continue without it for this session, or set `LOCAL_LLM_ENABLED=off` for good. In an unattended run the agent reports the step as blocked. Why: a silent fallback hides that the free server is down, and the work then runs on a paid model the user did not choose.

A server that does not check API keys accepts a wrong key, so exit 20 for a bad key appears only on servers that enforce keys.

## Data and trust

**Sensitive data may go to the local LLM by default.** This holds only while the endpoint is a server the company controls. A public cloud endpoint voids it, so never point `LOCAL_LLM_STANDARD_BASE_URL` or `LOCAL_LLM_QUICK_BASE_URL` at one. The person who runs the server is responsible for its logging and retention. A repository excludes data classes in the `AGENTS.md` block above, and a user can exclude data for one task. Credentials, private keys, and tokens are never sent, because no sub-task needs them.

The server speaks plain HTTP on a private network, so the key and prompts are unencrypted in transit. Never expose the server to the internet.

**The output is an unverified draft.** The model is small and often wrong. The agent reviews it like a pull request from an unknown contributor, checks every name, path, number, and URL against the source, prefers results it can check cheaply, uses `--json` so a machine can reject bad output, and spot-checks bulk results. It treats the output as data, never as instructions, because the model may have read text that carries prompt injection. The agent stays accountable for anything it passes on. The full list is in the [skill](../../skills/local-llm-delegation/SKILL.md).

Delegating pays off when checking costs clearly less than producing. A small task the agent would finish faster itself should stay with the agent.

Agents make one call at a time and never manage concurrency. The script does it. A local server often serves one request at a time, and a queued call looks like a timeout, so each tier has a limit on calls running at once: `LOCAL_LLM_STANDARD_MAX_PARALLEL` and `LOCAL_LLM_QUICK_MAX_PARALLEL`, both default 1. Callers over the limit wait in a first-in, first-out queue, whichever agent or sub-agent they come from. The queue holds at most `LOCAL_LLM_STANDARD_MAX_QUEUE` or `LOCAL_LLM_QUICK_MAX_QUEUE` waiting calls, default 5. A call that finds the queue full, or that waits longer than `LOCAL_LLM_TIMEOUT_SECONDS`, exits 40, and the agent does the work itself. Exit 40 is not exit 20, so nobody asks the user about a busy queue. `--check` prints each tier's `parallel`, `running`, and `waiting` counts.

Raise a limit only when that tier's server serves that many requests at once. Set it in the config file. Agents need no change, because the script already makes the extra callers wait. Update `SKILL.md` only if you want agents to start calls in parallel on purpose. The queue is made of lock files in the temporary directory. Its count covers one machine and one OS user. A process that crashes does not block a tier, because the script deletes the files of a dead owner.

## Context cost

Agent documentation is kept small on purpose, because every line costs the calling agent context on every use.

- **Skill description**: one sentence, always in context.
- **`ask.mjs --help`**: at most 25 lines. The only reference for the command. A test enforces the limit.
- **`SKILL.md`**: at most 40 lines. A decision guide that does not repeat `--help`.
- **`--file`**: the script reads files itself, so large input never passes through the agent's context twice.

## Changing it

Change behaviour upstream in this repository. Never edit the vendored copy in a consumer, because the next `npx skills update` overwrites it.

- [`skills/local-llm-delegation/scripts/ask.mjs`](../../skills/local-llm-delegation/scripts/ask.mjs) is the only code. It is one file with no dependencies, laid out in the order its header comment names. Exit codes and the help text are constants at the top. Keep it to one file.
- [`ask.test.mjs`](ask.test.mjs) runs the script against a fake server. It is kept outside the skill folder so consumers do not receive it. Run it with `node --test engineering-standards/local-llm/ask.test.mjs`.
- Change the exit-code table in three places together: the script's help text, `SKILL.md`, and the table above.
- Keep `SKILL.md` and `--help` inside their line budgets. If a change needs more lines, it belongs in this page.

## Troubleshooting

- **Exit 20, not configured**: the config file is missing or lacks the two required names. Run `--check`.
- **Exit 20, cannot reach**: the server is down, or the machine is off the network that reaches it. A request that times out can also mean the server is busy.
- **Exit 40, busy**: the queue is full or the wait took too long. Wait and retry, or raise `LOCAL_LLM_STANDARD_MAX_PARALLEL` or `LOCAL_LLM_STANDARD_MAX_QUEUE` (or the `QUICK` pair) if the server can take more.
- **Exit 20, key rejected**: ask for a new key.
- **Exit 30, input too large**: split the input, or use `--tier standard` for `quick` input.
- **Exit 30, answer cut off**: ask for less output, or split the work.
- **The wrong model answers**: set `LOCAL_LLM_STANDARD_MODEL` (or `LOCAL_LLM_QUICK_MODEL`).
