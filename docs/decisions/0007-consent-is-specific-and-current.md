# 0007: Consent is specific and current

- Date: 2026-10-07
- Status: decided

## Decision

Consent counts only when it is specific and current: the last message a person typed names this
action and its target. Jev weighs that message when it judges a soft rule, and the judge can
overturn a deny on the same grounds. Nothing else counts as consent: a bare "yes", an earlier
message, the original or delegated task, or anything a tool or an agent wrote. A hard rule never
clears by consent. Most consent stops are gone, because the narrowed rules and the task scope cover
the task's own work. Jev and the judge both get the task scope summary and the checkout's remotes.
[The user message](../architecture/evidence/user-message.md) says which message counts.

## Why

- Consent that nothing claimed was the largest remaining stop.
- The old rule allowed only 16 of 77 samples that a user had authorised exactly.

## Rejected alternatives

| Option                                        | Why not                                                                                                                                                                                                                   |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| the models infer consent from earlier context | Jev's context window, about 64,000 tokens per request and about 32,000 for the state plus one question, can't hold a full transcript; and Jev and the judge would each pay again for context the main agent already holds |

## Consequences

- Consent is only as good as the judge.
