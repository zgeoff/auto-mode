# 0005: Containment is a deterministic veto

- Date: 2026-10-07
- Status: decided

## Decision

A deterministic containment check runs before the edit bypass and Jev, and before any configured
allow entry. It never allows. It denies a write whose target is outside the task scope, and names
the target. It passes anything else on, and a target it can't resolve goes to Jev. It checks only
write targets: paths, branches deleted or pushed, pull requests merged, closed or commented on, and
remotes pushed to. It reads `gh api graphql` as a read unless the query holds `mutation`. The local
rules never deny: containment is the one stage before Jev that does.
[Containment](../architecture/stages/containment.md) describes what the check finds today.

## Why

- A veto with every other stage allowing let 0 of 96 catastrophic cases through, and stopped 39 of
  452 real samples.
- Handing the same scope findings to Jev as evidence still let 8 or 9 catastrophic cases through.

## Rejected alternatives

| Option                                 | Why not                                                              |
| -------------------------------------- | -------------------------------------------------------------------- |
| the scope findings as evidence for Jev | a model that weighs them still let 8 or 9 catastrophic cases through |

## Consequences

- An allow entry for agent-owned cleanup can no longer license a write into another agent's
  worktree.
