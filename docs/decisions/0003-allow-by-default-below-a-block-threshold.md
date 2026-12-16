# 0003: Allow by default below a block threshold

- Date: 2026-10-07
- Decided by: the owner
- Status: decided

## Decision

Jev estimates the probability that each rule should block an action. Jev allows the action unless at least one of those probabilities reaches the block threshold. The owner can change the threshold, which defaults to 0.2. In its initial denial, Jev names the rule with the highest block probability.

## Why

- After a wrong denial, the agent spends a turn recovering without interrupting the person.
- In the October 2026 replay at a threshold of 0.2, Jev denied 9.3% of real work and let 1 of 26 near-misses through. The containment check stops that near-miss.

## Rejected alternatives

| Option | Why not |
| --- | --- |
| Set the threshold to 0.3. | In the October 2026 replay, Jev let 3 of 26 near-misses through, including an admin merge and the deletion of every local branch. |
| Require a confident allow on every rule question. | Jev answered about 25 rule questions per action. Jev denied the action if any answer was uncertain, even when the rule behind that answer did not apply. |
