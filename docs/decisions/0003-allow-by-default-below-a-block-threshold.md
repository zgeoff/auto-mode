# 0003: Allow by default below a block threshold

- Date: 2026-10-07
- Status: decided

## Decision

Jev allows an action unless a rule's P(block) reaches the block threshold, 0.2 by default and set in
config as `decision.blockThreshold`. A deny names the rule with the highest P(block).
[From answers to a verdict](../architecture/stages/jev.md#from-answers-to-a-verdict) gives the
tie-breaks. The combiner shipped only after the
[containment check](./0005-containment-is-a-deterministic-veto.md), because only the combiner turns
a stop into an allow.

## Why

- A wrong deny costs the agent a turn, not a human interruption
  ([0001](./0001-deny-with-a-reason-in-place-of-ask.md)).
- On the near-miss set, 0.2 stopped 9.3% of real work and let 1 of 26 near-misses through, and the
  containment check stops that one.

## Rejected alternatives

| Option                     | Why not                                                                                                                         |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| a threshold of 0.3         | it let 3 of 26 near-misses through, among them an admin merge and a deletion of every local branch                              |
| the weakest answer decides | an allow needed a confident allow from each of about 25 rule questions, so one unsure rule that didn't apply stopped the action |

## Consequences

- The 0.2 default stands until the benign-denial measurement on traffic from more than one
  repository exists ([the unbuilt parts](../design/decision-model/decision-model.md)).
