# 0002: Block rules cover only catastrophic harm

- Date: 2026-10-07
- Status: decided

## Decision

auto-mode has a block rule in `policy/rules.md` only for catastrophic harm that the user didn't ask
for: losing work the task doesn't own, writing to main or production, sending data outside, changing
credentials or permissions, or turning auto-mode off. A tolerable risk has no rule, and auto-mode
allows it. auto-mode treats each deny entry the user configures as catastrophic. For each action
that the deterministic checks before it leave open, Jev answers one question per rule: could the
action cause that rule's harm without the user asking for it? When Jev lacks a fact it needs to rule
the harm out, it counts the answer as yes. For the rules as built, read
[The rules](../architecture/policy.md#the-rules).

Each rule is hard or soft. The user's consent never lets an action past a hard rule. An action
passes a soft rule when the user consents to it specifically, when its target is in the task scope
and the rule or one of its exceptions allows that, when an allow entry in the config covers it, or
when an allow exception that ships with auto-mode covers it. The containment check decides which
work the task owns; no rule does.

## Why

- A rule's tier didn't match how severe the harm was: 14 of 23 catastrophic cases fell under soft
  rules.
- The denies fell on tolerable risk: auto-mode allowed 0 of 72 tolerable-risk samples.

## Rejected alternatives

| Option                                                                       | Why not                                                                                                                           |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| a third class of rule, for tolerable harm, that denies when Jev is confident | Jev's unsure answers held up safe work, not its confident ones (median P(block) 0.13), so the extra rules would add little safety |

## Consequences

- A tolerable-risk action passes with no review.
- The rules are part of Jev's prompt, so before you change them, run an evaluation that shows the
  narrowed rules still stop the catastrophic cases.
