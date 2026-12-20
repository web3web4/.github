# PR Creation Data

For the moment the work is done and you are about to open the issue, the branch, the commit, and the pull request by hand.

The default answer is one long block of prose that you have to cut into pieces, with titles that do not follow the repository's convention. This prompt makes each field a separate block that you can paste into the GitHub form as it is.

```text
Give me the data to open an issue and a pull request for the change in this
session.

Output each field below under a bold label, each in its own fenced code block,
ready to paste into the GitHub form:
- issue title
- issue description
- branch name
- commit message
- PR title
- PR description

Rules:
- Keep every field short. A description says what changed and why, not how.
- Follow the branch, commit, and title conventions in this repository's
  AGENTS.md. If it has none, use `type/issue-number-description` for the branch
  and `type(scope): description` for the commit and the PR title.
- Use [issue number, or "the next free number"] as the issue number.
- Nothing outside the six blocks.
```

**Filling it in:** paste it into the session that made the change, so the model can read the diff. In a fresh session, attach the diff.
