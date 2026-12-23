# Task Board Prompts

Paste one into a new session, in any repository that uses the [`task-plans`](../skills/task-plans/SKILL.md) skill. They say what you want and leave the method to the agent, so use your strongest model.

## Triage the notes

```text
Triage task-plans/todo/notes.md.

I want to end up with a plan on the board for everything in there that is
clearly needed and has real value, and a notes file that holds only what is
still true and worth keeping. What is worth doing depends on what this project
is for and on the code as it is today, not on how a note argues for itself.

How you get there is your call: merge, reshape, rewrite, delete. Push back where
something should not be done or there is a better way, including on what I ask
for here.

Stop at the plans; I decide what gets built. Then tell me what you decided and
why, and where you think I might disagree.
```

Commit `notes.md` first, so the diff shows every note that was changed or deleted.

## Do the next task

To choose the card yourself, name it in the first line.

```text
Take the next task from the board and see it through.

The card records what was wanted when it was written. Own the result it is
after, not its wording: check that it still makes sense for this project and the
code as it is today, and change the plan where you see a better way. If it
should not be done, or something else clearly matters more, tell me before you
build.

Hand over work you would defend as the best way to solve the problem: finished,
proven to work, and no bigger than the problem needs. Make the decisions that
are yours to make and bring me only the ones that are mine.

Then tell me what you built, where you left the plan and why, and what you are
least sure of.
```

## Review and take ownership

The reviewer fixes what it finds, and you accept the result. To review something else, name the card, branch or diff in the first line.

```text
Review the next card waiting in review, as reviewer-1, and take ownership of the
change.

Start from the problem it should solve, not from the solution in front of you.
Is this the best way to solve it? Should all of it exist? What is missing, and
what breaks? The plan, the outcome and the passing tests are claims to check,
not proof.

The change is yours now. Where it is not done the best way, push back and make
it right yourself, whether that takes one line or a different design. Where it
is already right, leave it alone. If you disagree with a decision I made, argue
it with me instead of quietly changing it.

Leave the card in review for me to accept. Tell me whether you would ship it,
what you changed and why, and what still worries you.
```

Use another model if you can. The board never offers a session a card that it wrote. In a harness with no session id it compares names instead, so the reviewer keeps its own name. Stage or commit the change first, so the reviewer's edits show as their own diff.

## Start an unattended worker

For agents that run with nobody watching; [what keeps that safe](../docs/task-plans/autonomous.md). Give each one a name that no other running agent uses.

```text
Read .agents/skills/task-plans/SKILL.md in full, then
.agents/skills/task-plans/autonomous.md. Work the board on your own as a
worker named worker-1. Stop when nothing is ready, or after 3 cards. Report
each card you moved to review/ and each question you blocked a card on.
```

## Start an unattended reviewer

```text
Read .agents/skills/task-plans/SKILL.md in full, then
.agents/skills/task-plans/autonomous.md. Review the board on your own as a
reviewer named reviewer-1. Stop when nothing waits for you. Report what you
accepted and what you returned, with the findings.
```

A reviewer under a different model from the worker catches more than the same model twice.
