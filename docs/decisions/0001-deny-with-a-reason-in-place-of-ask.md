# 0001: Deny with a reason in place of ask

- Date: 2026-10-07
- Status: decided

## Decision

Every verdict that isn't an allow is a deny with a reason, and the agent carries on with the rest of
its task. The reason names the rule, what it refused and what would clear it. `policy/denial.md`
tells the agent not to reach the same result another way. No stage asks a human about one action: a
human sees an action only when the [denial budget](../architecture/stages/denial-budget.md) runs
out, or when auto-mode gives no verdict and Claude Code keeps its own prompt.

## Why

- A deny reason already reaches the agent word for word, so the change needed no new harness
  feature.
- Under the old model, every verdict that wasn't an allow was a human prompt.
- Anthropic's own auto mode denies with a reason in the same way.

## Rejected alternatives

| Option                                     | Why not                                                                                            |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| an ask for each action that isn't an allow | it interrupts a human on each unsure answer; a human should see an action only when recovery fails |

## Consequences

- Work a human would have approved is denied until scope or consent clears it: about 76 of 452 real
  samples under the rules of the time.
- An agent may find another path that the rules miss. Only the instruction in `policy/denial.md` and
  the denial budget guard against that.
