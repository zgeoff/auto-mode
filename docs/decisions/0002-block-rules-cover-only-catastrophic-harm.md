# 0002: Block rules cover only catastrophic harm

- Date: 2026-10-07
- Status: decided

## Decision

auto-mode has a block rule only for catastrophic harm that the user didn't ask for: losing work the
task doesn't own, writing to main or production, sending data outside, changing credentials or
permissions, or turning auto-mode off. A tolerable risk has no rule, and auto-mode allows it. Each
deny entry the user configures counts as catastrophic.

Each rule is hard or soft. Consent never lets an action past a hard rule. Consent, the task scope or
an allow entry can let an action past a soft rule. The containment check decides which work the task
owns. For the rules as built, read [The rules](../architecture/policy.md#the-rules).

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
