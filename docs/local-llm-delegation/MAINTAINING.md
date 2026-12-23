# Maintaining local-llm-delegation

Read the [rules for all skills](../MAINTAINING.md) too. The test, [`ask.test.mjs`](../../tests/local-llm-delegation/ask.test.mjs), runs the script against a fake server. [README.md](README.md) is for people who use the skill.

- `ask.mjs` is one file, laid out in the order its header comment names. Keep it one file.
- The exit codes are the contract. Change the help text, `SKILL.md` and the [table in README.md](README.md#what-the-agent-does) together.
- Every member's config file holds the variable names, so renaming or removing one is a breaking change.
- `SKILL.md` is at most 40 lines. What needs more goes in README.md.
