# Maintaining the task-plans skill

Read the [rules for all skills](../MAINTAINING.md) too. What each script owns is in its header comment.

The skill works the same with or without a person. Every action is a command, and the board is only a view and a way to steer. A person and an agent do the same thing with the same word. A stuck agent can free itself, or [autonomous.md](autonomous.md) names the command a person runs.

The tests hold these limits: `description` 400 characters, `SKILL.md` 110 lines, `--help` 25 lines.

## What changes together

- **A rule or a command**: `scripts/lib/`, then the script that exposes it, `--help`, and a case in [`tests/task-plans/`](../../tests/task-plans/). A new flag stops there: `SKILL.md` changes only when agents should act differently, because every task pays for it. A new or stricter `check` rule fails old cards, so it is a breaking change.
- **The board**: [board.md](board.md), and the screenshots if it looks different. They show a tree of invented cards; retake all five so they match. Try the page in a browser on a scratch tree, because the buttons really move files, and at a phone width.
- **The process**: [the board prompts](../../prompt-library/task-plans.md), [autonomous.md](autonomous.md), and the [adoption files](../../adoption/) that introduce it to new repositories.

## Decisions worth knowing

- **Card data is not in the card**, because an agent doing a task should not pay for rank and history.
- **One data file per card.** In one shared file, branches that each add or change a card conflict in git, and every write is refused until someone resolves it.
- **A worker is its name plus its session id.** Neither alone identifies one: sessions share a model's name, some subagents share a session id, and a restarted agent has a new one. So `next` resumes on both, `--resume` takes over by name, and the review rule compares ids when both sides have one.
- **Nothing takes a card from an agent.** A slow agent and a dead one look the same, and a wrong takeover costs more than waiting.
- **The board writes only to a repository with the same `scripts/lib/`.** Another version may have other rules for the same files.
- **The page's two libraries are unmodified npm builds**, minus the source-map comment: `dist/browser/markdown-it.esm.min.mjs` and DOMPurify's `dist/purify.es.mjs`, each with its `.LICENSE.txt`. DOMPurify is what keeps HTML in a card from running, and Node cannot test that. After touching it or `markdown.mjs`, open a card with hostile HTML in a browser: scripts, event handlers, `javascript:` and `data:` links, SVG, MathML, forms, `style`, `id`.
