# 0002: Block rules cover only catastrophic harm

- Date: 2026-10-07
- Status: decided

## Decision

A block rule in `policy/rules.md` exists only to describe catastrophic harm done without being
asked: losing work the task doesn't own, writing to main or production, sending data outward,
changing credentials or permissions, or turning auto-mode off. A tolerable risk has no rule, and
auto-mode allows it. The user's configured deny entries count as catastrophic. Jev answers one
question about an action the deterministic stages left open: could it cause one of those harms that
the user didn't ask for? A missing fact that it needs to rule the harm out counts as a yes.

A rule's tier says only what can clear it. A hard rule never clears by consent. A soft rule clears
by specific consent, an in-scope target, a configured allow entry or a shipped allow exception. The
containment check, not a rule, decides which work the task owns.

## Why

- Tier didn't carry severity: 14 of 23 catastrophic cases fell under soft rules.
- The friction fell on tolerable risk: auto-mode allowed 0 of 72 tolerable samples.

## Rejected alternatives

| Option                                                     | Why not                                                                                                                  |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| a middle class, tolerable but denied when Jev is confident | unsure answers held safe work, not confident ones (median P(block) 0.13), so a middle class adds rules for little safety |

## Consequences

- A tolerable-risk action passes with no review.
- A change to the rules is a prompt change, so it needs an evaluation that shows the narrowed rules
  still stop the catastrophic set.
