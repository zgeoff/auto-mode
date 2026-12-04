# 0001: Deny with a reason in place of ask

- Date: 2026-10-07
- Status: decided

## Decision

When auto-mode doesn't allow an action, it denies it with a reason, and the agent carries on with
the rest of its task. The reason names the rule, what it refused and what would let the action
through. A deny that comes from a failed model call carries only the failure. In `policy/denial.md`,
auto-mode tells the agent not to reach the same result another way. No part of auto-mode asks a
human about a single action. A human sees an action only when the agent runs out of its
[denial budget](../architecture/stages/denial-budget.md), or when auto-mode gives no verdict and
Claude Code shows its own prompt.

## Why

- Claude Code already passes a deny reason to the agent word for word, so the change needed no new
  Claude Code feature.
- Before this change, auto-mode denied an action only when a rule matched with confidence, and asked
  a human about every action it was unsure of.
- Anthropic's own auto mode denies with a reason in the same way.

## Rejected alternatives

| Option                                                | Why not                                                                                                                             |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| ask a human about each action auto-mode doesn't allow | it interrupts a human each time auto-mode is unsure; a human should see an action only when the agent can't recover from its denies |

## Consequences

- auto-mode denies work a human would have approved, until the task scope or the user's consent lets
  it through. Under the rules at the time, that was about 76 of 452 samples of real traffic.
- An agent may find another way to do a denied action, one that the rules miss. Only the instruction
  in `policy/denial.md` and the denial budget guard against that.
