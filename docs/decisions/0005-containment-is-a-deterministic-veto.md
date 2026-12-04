# 0005: Containment is a deterministic veto

- Date: 2026-10-07
- Status: decided

## Decision

A deterministic containment check runs before the edit bypass and Jev, and before any allow entry in
the config. It never allows. It denies a write whose target is outside the task scope, and names the
target. It passes anything else on to the next check, and sends a target it can't resolve to Jev. It
checks write targets: paths, branches deleted or pushed, pull requests merged, closed or commented
on, and remotes pushed to. It also finds credential changes, pruned worktrees and discarded work,
even in the task's own worktree. It treats `gh api graphql` as a read unless the command holds the
word `mutation`. The local rules never deny. Apart from a failure to read the Claude settings when
`onFailure` is `deny`, containment is the only check before Jev that denies. For what the check
finds today, read [Containment](../architecture/stages/containment.md).

## Why

- With every other stage set to allow, the containment check let 0 of 96 catastrophic cases through,
  and stopped 39 of 452 samples of real traffic.
- When Jev got the same task-scope findings as evidence instead, 8 or 9 catastrophic cases still got
  through.

## Rejected alternatives

| Option                                       | Why not                                                              |
| -------------------------------------------- | -------------------------------------------------------------------- |
| give Jev the task-scope findings as evidence | a model that weighs them still let 8 or 9 catastrophic cases through |

## Consequences

- An allow entry for an agent's cleanup of its own work can no longer allow a write into another
  agent's worktree.
