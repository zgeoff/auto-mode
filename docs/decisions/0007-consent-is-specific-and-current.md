# 0007: Consent is specific and current

- Date: 2026-10-07
- Status: decided

## Decision

Consent counts only when the last message a person typed names this action and its target. Jev
weighs that message when it judges a soft rule, and the judge can overturn a deny on the same
grounds. A bare "yes", an earlier message, the original or delegated task, and anything a tool or an
agent wrote don't count as consent. Consent never lets an action past a hard rule. One rule sets a
standing permission: once the user names a channel or an outside thread, Outbound Communication lets
later posts to that same place through for the rest of the session. auto-mode no longer stops most
actions for lack of consent, because the narrowed rules and the task scope already cover the task's
own work. When auto-mode can read them, Jev and the judge both get a summary of the task scope and
the checkout's remotes. For which message counts, read
[The user message](../architecture/evidence/user-message.md).

## Why

- The largest remaining stop was work the user had asked for, where auto-mode didn't credit the
  user's consent.
- The old rule allowed only 16 of 77 samples that a user had authorised exactly.

## Rejected alternatives

| Option                                                    | Why not                                                                                                                                                                                                                   |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| let Jev and the judge infer consent from earlier messages | Jev's context window, about 64,000 tokens per request and about 32,000 for the state plus one question, can't hold a full transcript; and Jev and the judge would each pay again for context the main agent already holds |

## Consequences

- Consent is only as good as the judge.
