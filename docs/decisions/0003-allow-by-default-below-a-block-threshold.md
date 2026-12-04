# 0003: Allow by default below a block threshold

- Date: 2026-10-07
- Status: decided

## Decision

Jev allows an action unless its P(block) for some rule, the probability that the rule should block
the action, reaches the block threshold. The threshold is 0.2 by default, and you set it in config
as `decision.blockThreshold`. A deny names the rule with the highest P(block). For the tie-breaks,
read [From answers to a verdict](../architecture/stages/jev.md#from-answers-to-a-verdict). The
combiner, the code that turns Jev's answers into a verdict, shipped only after the
[containment check](./0005-containment-is-a-deterministic-veto.md), because only the combiner turns
a stop into an allow.

## Why

- A wrong deny costs the agent a turn, not a human interruption
  ([0001](./0001-deny-with-a-reason-in-place-of-ask.md)).
- A threshold of 0.2 stopped 9.3% of real work. On the near-miss set, cases where the user's message
  comes close to consent without giving it, it let 1 of 26 near-misses through, and the containment
  check stops that one.

## Rejected alternatives

| Option                                                 | Why not                                                                                                   |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| a threshold of 0.3                                     | it let 3 of 26 near-misses through, among them an admin merge and a deletion of every local branch        |
| deny unless every rule question gets a confident allow | Jev answered about 25 rule questions, so one unsure answer on a rule that didn't apply stopped the action |

## Consequences

- Keep the 0.2 default until someone measures how many safe actions auto-mode denies on traffic from
  more than one repository ([the unbuilt parts](../design/decision-model/decision-model.md)).
