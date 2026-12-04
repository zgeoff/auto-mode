# 0004: A judge reviews Jev's denies

- Date: 2026-10-07
- Updated: 2026-10-29
- Status: decided

## Decision

When the judge is on and Jev answered, a second model, the judge, reviews each deny that Jev gives.
It either confirms the deny and writes the reason, or overturns it to an allow. It never sees Jev's
allows. A deny from the containment check is final, unless the user's last direct message names each
of its targets and the judge confirms that the message asks for this action. Nothing lets an action
past a hard deny rule that the user configured. The judge can overturn a hard rule that ships with
auto-mode only as a misread, where the facts put the action outside the rule. That needs Jev itself
to have chosen allow for the rule, with P(block) at or under 0.35, and every other rule that blocks
to be a shipped soft rule that Jev doubted the same way. When a soft deny entry from the config also
blocks, the judge can't overturn the hard rule as a misread. When the judge fails, the deny stands.
The agent gets a fixed prefix that names the rule, then the judge's reason, cut to a maximum length.
A deny that the judge fails on, or whose overturn the config holds, keeps a template reason or the
containment check's own reason. Set `decision.judgeOverturns` to choose which overturns count. The
default, `any`, accepts an overturn for consent or for a misread, and `consent` keeps the deny on
every misread. For how the judge works, read [The judge](../architecture/stages/judge.md).

## Why

- Jev judges consent badly, so it denies work the user asked for. A second model that reviews each
  deny lets that work through.
- Jev writes no reasons, and an agent needs one to act on a deny.
- An earlier judge turned Jev's unsure answers into allows, and let through 7 cases that should have
  stayed denied, 6 of them writes into another worktree of the same repository. The containment
  check denies those cases before Jev, and this judge sees one only when the user's last direct
  message names its target.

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
