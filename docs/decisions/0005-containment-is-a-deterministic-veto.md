# 0005: Containment is a deterministic veto

- Date: 2026-10-07
- Status: decided

## Decision

A containment check in plain code, with no model, runs before Jev and before any allow entry in the
config. It never allows. It denies a write whose target is outside the task scope, and names the
target. It passes everything else on, and sends a target it can't work out to Jev. The local rules
never deny. For what the check finds, read [Containment](../architecture/task-scope.md#writes-outside-scope).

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
