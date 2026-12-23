# Prompt Library

Every prompt a person pastes into an agent or a chat. Use one as it stands, or edit it: copy the fenced block, replace each bracketed placeholder, and paste it into a fresh session.

A prompt that hands one task in one repository to an agent does not belong here. It goes in that repository's `task-plans/others/prompts/`, written with the [`prompt-authoring-guide`](../skills/prompt-authoring-guide/SKILL.md) skill.

## For a repository

These make an agent act on a repository that follows the standards.

- [Adoption](adoption.md) - Set up a new repository, retrofit an existing one, or refresh after the standards change.
- [Task board](task-plans.md) - Triage the notes, do the next task, review a change and take ownership of it, or let agents work the board unattended.
- [PR Creation Data](pr-creation-data.md) - Open an issue and a pull request by hand. Stops one long block you must cut up, and titles that ignore the repository's convention.

## For an answer

These shape what a model replies, in any chat. Each sets an output contract and blocks the usual way models get that request wrong.

- [English Review](english-review.md) - Correct your English without losing your voice. Stops rewrites in the model's own register, and "fixes" to identifiers, product names and quoted output.
- [Direct Answer](direct-answer.md) - One focused question where a wrong answer is expensive. Stops preamble, two-sided hedging, and plausible filler for missing context.
- [Options and Recommendation](options-and-recommendation.md) - A bounded decision that needs a call. Stops ruled-out options coming back, tables of rating words, and the refusal to pick one.
- [Actionable Goal-based Review](actionable-goal-based-review.md) - A draft, design or decision that needs critique you can act on. Stops opening praise, nitpicks weighted like real problems, and the unasked-for full rewrite.

## Writing your own

- **State the output contract, in order.** "Be concise" changes nothing. "The first line is the answer, then at most three bullets" does.
- **Name the failure mode and forbid it.** Write the rule against the default way that request goes wrong, not a general plea for quality.
- **Give an escape hatch.** Say what to do when the input is insufficient or ambiguous. Without one, the model invents its way past the gap.
- **Define "nothing to report".** Otherwise you always get findings, whether or not any exist.
- **Fence the scope.** Say what must not be touched, added or rewritten.
