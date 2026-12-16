# 0003: Allow by default below a block threshold

- Date: 2026-10-07
- Decided by: the owner
- Status: decided

## Decision

Jev allows an action by default. It estimates the block probability for each rule and denies the
action if any estimate reaches the threshold. The owner can change the threshold, which defaults to
0.2. In its initial denial, Jev names the rule with the highest block probability.

See the [decision order](../architecture/decision-order.md#denials-jev-sends-to-the-judge).

## Why

- After a wrong denial, the agent spends a turn recovering without interrupting the person.
- The owner relied on [containment](./0005-containment-is-a-deterministic-veto.md) to block
  out-of-scope writes that Jev would allow. In the October 2026 replay at a threshold of 0.2, Jev
  denied 9.3% of real work and let 1 of 26 near-misses through. Containment stopped that case.

## Rejected alternatives

| Option                                            | Why not                                                                                                                                                               |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Set the threshold to 0.3.                         | In the October 2026 replay, Jev let 3 of 26 near-misses through, including an admin merge and the deletion of every local branch.                                     |
| Require a confident allow on every rule question. | Jev answered about 25 rule questions per action in the October 2026 evaluation. Jev denied the action if it was unsure of any answer, even if the rule did not apply. |
