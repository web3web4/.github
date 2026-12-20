# Letting agents work the board

A person does not have to sit at the board. Put cards in `todo/` in the order you want, start one or more agents with a role, and let them run. Workers take cards from the top of `todo/`, do them, review their own work and hand it over in `review/`. Reviewers take cards from `review/` and accept them into `done/` or return them to `doing/` with their findings. The loops, and the rules the agents follow, are in [`autonomous.md`](../../skills/task-plans/autonomous.md), which the skill loads only for this case.

## What makes it safe to leave alone

- **No card goes to two agents.** `plans.mjs next --claim` picks a card and takes it in one locked step, and every write to `task-plans/` takes the same short lock. Agents running at the same time never get the same card and never lose each other's changes.
- **Nobody accepts their own work.** `next review` never gives a reviewer a card it wrote. With only one agent, its work waits in `review/` for you.
- **Work that waits for you does not stop the others.** A worker that needs a decision blocks its card with the question, and takes the next card. When you clear `blocked`, the same worker gets the card back first. A card returned by a reviewer goes back to its author the same way.
- **Dependencies hold.** A card that depends on another one is skipped until that one is in `done/`. `set` refuses a dependency loop.
- **A stopped agent holds its card until you free it.** Nothing takes a card from a worker that is slow or gone. `plans.mjs stats` lists the oldest cards in `doing/` and `review/`; "Steer from the command line" below frees one.
- **Agents stop by themselves** when `next` finds nothing ready, or at the limit you give them.
- **Git stays with you.** No agent stages or commits, unless your `AGENTS.md` says otherwise.

## Start a worker

Give each agent a name that no other running agent uses. Paste this into a new agent session:

```text
Read .agents/skills/task-plans/SKILL.md in full, then
.agents/skills/task-plans/autonomous.md. Work the board on your own as a
worker named worker-1. Stop when nothing is ready, or after 3 cards. Report
each card you moved to review/ and each question you blocked a card on.
```

## Start a reviewer

```text
Read .agents/skills/task-plans/SKILL.md in full, then
.agents/skills/task-plans/autonomous.md. Review the board on your own as a
reviewer named reviewer-1. Stop when nothing waits for you. Report what you
accepted and what you returned, with the findings.
```

Run the reviewer under a different model from the worker if you can: a second model catches more than the same model twice.

## Steer from the command line

Every action on the board is also a command. Run them from anywhere inside the repository (`P=.agents/skills/task-plans/scripts/plans.mjs`):

| To | Run |
| --- | --- |
| See the board | `node $P` (todo, doing, review, with priority, owner and blocked) |
| See the flow | `node $P stats` |
| See what the agents did | `node $P log` (the latest moves, who made them, newest first) |
| Add a card | `node $P new <category> <slug> --todo --priority high --summary "<line>" --by "<you>"` |
| Turn a note into a card | `node $P notes` then `node $P notes promote N <category> --by "<you>"` |
| Put a card first | `node $P order CARD --top`, or `node $P set CARD --priority critical` |
| Make a card wait for another | `node $P set CARD --depends OTHER` |
| Answer a blocked card | write the decision into the artifact, then `node $P set CARD --blocked ""` |
| Free a card whose agent stopped | start the agent again under the same name; or `node $P set CARD --owner "<other>"`, `node $P move CARD todo`, or (in review) `node $P set CARD --reviewer ""` |
| Accept work | `node $P move CARD done --by "<you>"` |
| Read one card | `node $P show CARD` |

`CARD` is a path, a file name, or the slug of a card not yet done. The [web board](board.md) shows the same board when you want to look, and follows the agents live.
