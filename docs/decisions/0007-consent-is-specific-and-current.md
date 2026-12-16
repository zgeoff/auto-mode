# 0007: Consent is specific and current

- Date: 2026-10-07
- Decided by: the owner
- Status: decided

## Decision

For Jev or the judge to count consent, the user must explicitly authorize the specific action and
target in the
[latest message they typed](../architecture/user-intent-evidence.md#prompt-origins-and-agent-identity).
When checking for consent, Jev and the judge disregard a bare "yes", earlier messages, the task
description, and anything a tool or agent wrote.

The judge can overturn a denial when the user's consent meets the same test. Jev and the judge
enforce hard rules even when the user consents.

## Why

- When auto-mode blocked a request in the October 2026 evaluation, the most common reason was that
  it missed the user's consent.
- In that evaluation, the user explicitly authorized the action and target in 77 samples. Under the
  old rule, auto-mode allowed only 16 of those samples.

## Rejected alternatives

| Option                                                     | Why not                                                                                                                                              |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Let Jev and the judge infer consent from earlier messages. | In October 2026, a full transcript exceeded Jev's context window. We would pay for Jev and the judge to each process the main agent's context again. |
