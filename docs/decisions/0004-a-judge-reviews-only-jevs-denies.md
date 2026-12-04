# 0004: A judge reviews only Jev's denies

- Date: 2026-10-07
- Updated: 2026-10-29
- Status: decided

## Decision

A generative judge reviews each deny that Jev gives, and confirms it with a written reason or
overturns it to an allow. It never sees Jev's allows. A containment deny is final, except under the
user-named grant. A configured hard deny never clears. A shipped hard rule clears only as a misread:
when Jev itself chose allow with P(block) at or under 0.35, and every other blocking rule is a soft
rule that Jev doubted the same way. The judge fails closed. The agent gets a fixed prefix with the
rule name, then the judge's reason, cut at a bounded length. `judgeOverturns` sets which overturns
count: `any`, the default, accepts consent and misread, and `consent` holds every misread.
[The judge](../architecture/stages/judge.md) describes the stage.

## Why

- Jev judges consent badly, so it denies work the user asked for. A second model that reviews each
  deny lets that work through.
- Jev writes no reasons, and an agent needs one to act on a deny.
- An earlier judge that promoted Jev's unsure asks to allow let through 7 controls, 6 of them writes
  into a sibling worktree. This judge never sees those cases, because the containment check decides
  them first.

## Rejected alternatives

| Option                                     | Why not                                                                    |
| ------------------------------------------ | -------------------------------------------------------------------------- |
| a judge that promotes unsure asks to allow | it allowed sibling-worktree writes, which only a deterministic check stops |
| the GLM and Spark presets as the judge     | they timed out or gave unreadable replies on about a third of calls        |

## Consequences

- A stand-in judge once allowed a stored-password change in a control case, so a soft-rule overturn
  needs its own catastrophic measurement.

## Changes

- 2026-10-11: any judge overturn may clear a soft rule by default, through `judgeOverturns: any`
  ([#131](https://github.com/zgeoff/auto-mode/pull/131)).
- 2026-10-22: a misread may clear a shipped hard deny that Jev chose to allow
  ([#295](https://github.com/zgeoff/auto-mode/pull/295)).
- 2026-10-29: a misread hard deny may clear past soft rules that block weakly
  ([#328](https://github.com/zgeoff/auto-mode/pull/328)).
