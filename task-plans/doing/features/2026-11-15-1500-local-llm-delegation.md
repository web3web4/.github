---
created: 2026-11-15 15:00
created_by: Copilot (AI assistant using Copilot SDK in VS Code)
---

## Context

Team members have a free local LLM. Agents should send it bulk and mechanical sub-tasks, with little context spent on instructions, per-machine configuration, a hard stop when it is unavailable, and the output treated as an unverified draft. The design and review are in the originating artifact in a consumer workspace (`2026-11-15-1150-free-local-llm-standard.md`, in the jobseeking workspace). This artifact tracks the work in this repository.

## Plan

- [x] Write `skills/local-llm-delegation/scripts/ask.mjs`: two tiers, per-machine config, exit-code contract, `--check`, `--json`, `--file`.
- [x] Write `engineering-standards/local-llm/ask.test.mjs` and keep it outside the skill folder.
- [x] Run the script against the real server: `--check`, `--json`, task, off, unreachable, oversized `mini`.
- [x] Write `skills/local-llm-delegation/SKILL.md` (40 lines or fewer).
- [x] Write `engineering-standards/local-llm.md` and `local-llm/local-llm.env.example`.
- [x] Update `engineering-standards/README.md`: Active Standards entry, skills table row, optional install note.
- [x] Extend `skills-drift.yml` to diff the whole skill folder. Test it against `main`: clean, edited `SKILL.md`, extra file, missing skill.
- [x] Add a `local-llm-tests` job to `standards.yml`. Update `AGENTS.md`: overview, skills list, a rule that the script, help, skill, standard, and test move together, and the test command.
- [ ] Lint changed Markdown, run `actionlint`, run the tests, and check every relative link.
- [ ] Open the PR, with approval. State the downstream effect in the commit body.

## Rationale

- **The default `skills` input of `skills-drift.yml` is unchanged.** Adding the skill there would fail every consumer that has not installed it. A repository that adopts the skill passes `skills:` explicitly.
- **`templates/AGENTS-template.md` is unchanged.** A template change couples three files and a CI check. The standard carries a copy-paste `AGENTS.md` block instead.
- **`skills-drift.yml` now diffs the whole skill folder.** `npx skills add --copy` copies the whole folder, so a shipped script can be edited in a consumer without failing a `SKILL.md`-only check. Verified in `vercel-labs/skills`: `src/installer.ts` copies the folder and `src/skill-hash.ts` skips only `metadata.json`, `.git`, and `__pycache__`. The change is backward compatible because the existing skills contain one file each.
- **The test sits outside the skill folder** so consumers do not receive it.
- **Downstream effect.** No existing consumer changes behaviour. The stricter drift check only differs for a skill folder with more than one file, and only the new skill has one. A consumer opts in by installing the skill.

---

## Outcome

*Pending review and PR.*
