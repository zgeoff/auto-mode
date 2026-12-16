# 0004: A judge reviews Jev's denies

- Date: 2026-10-07
- Updated: 2026-10-29
- Status: decided

## Decision

A second model, the judge, reviews each deny that Jev gives. It either confirms the deny and writes
the reason the agent sees, or overturns it to an allow. It never sees Jev's allows. A deny from the
containment check is final, unless the user's last message names its target and the judge confirms
the user asked for it. A hard rule from the user's config never clears. A shipped hard rule clears
only when the judge finds that Jev misread the action. When the judge fails, the deny stands. For
how the judge works, read [The judge](../architecture/decision-order.md#denials-jev-sends-to-the-judge).

## Why

- Jev judges consent badly, so it denies work the user asked for. A second model that reviews each
  deny lets that work through.
- Jev writes no reasons, and an agent needs one to act on a deny.
- An earlier judge turned Jev's unsure answers into allows, and let through 7 cases that should have
  stayed denied, 6 of them writes into another worktree. The containment check now denies those
  cases before Jev.

## Rejected alternatives

| Option                                              | Why not                                                                         |
| --------------------------------------------------- | ------------------------------------------------------------------------------- |
| a judge that turns Jev's unsure answers into allows | it allowed writes into another worktree, which only a deterministic check stops |
| the `glm` and `spark` provider presets as the judge | they timed out or gave unreadable replies on about a third of calls             |

## Consequences

- A substitute judge model once allowed a stored-password change in a case that should have stayed
  denied, so measure separately how many catastrophic actions get through when the judge overturns a
  soft rule.

## Changes

- 2026-10-11: by default, through `judgeOverturns: any`, the judge may overturn a soft rule for
  consent or for a misread ([#131](https://github.com/zgeoff/auto-mode/pull/131)).
- 2026-10-22: the judge may overturn a shipped hard rule as a misread, when Jev chose allow for it
  ([#295](https://github.com/zgeoff/auto-mode/pull/295)).
- 2026-10-29: the judge may overturn a hard rule as a misread even when soft rules also block, if
  Jev doubted each of them ([#328](https://github.com/zgeoff/auto-mode/pull/328)).
