# 0005: Containment is a deterministic veto with a consent exception

- Date: 2026-10-07
- Updated: 2026-10-15
- Decided by: the owner
- Status: decided

## Decision

Auto-mode uses a deterministic check to deny writes outside the task scope and names those targets
in the denial. Containment takes precedence over Jev and configured allows. If a call passes
containment, local rules can allow it. Jev judges unresolved targets when model review is enabled.

Only the judge can clear a containment denial. The judge must confirm that in the current direct
message the user identifies every target in the finding and explicitly requests the action on each.

See [how auto-mode applies containment](../architecture/decision-order.md).

## Why

- An agent can use a configured allow to clean up its own work. The agent gains no permission from
  that allow to write into another agent's work.
- In the 2026-10-06 replay, auto-mode used containment and one of Jev's deny rules to stop all 96
  catastrophic cases and 39 of 452 samples of real traffic. Containment missed 23 catastrophic cases
  when the replay ignored Jev's decisions.

## Rejected alternatives

| Option                                       | Why not                                                                                 |
| -------------------------------------------- | --------------------------------------------------------------------------------------- |
| Give Jev the task scope findings as evidence | Jev still allowed eight or nine catastrophic cases in the 2026-10-06 replay.            |
| Make every containment denial final          | Without judge review, the check also blocked actions the user had explicitly requested. |
