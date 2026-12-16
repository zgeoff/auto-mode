# 0005: Containment is a deterministic veto with a consent exception

- Date: 2026-10-07
- Updated: 2026-10-15
- Decided by: the owner
- Status: decided

## Decision

Auto-mode uses a deterministic check to deny writes outside the task scope and names those targets
in the denial. The check takes precedence over Jev and configured allows. It never allows an action
and leaves unresolved targets for a later decision. When the check finds no reason to deny, local
rules can allow the action or pass it on for review.

Only the judge can clear a containment denial. The judge must confirm that the user's current
direct message names every target of the action, including targets in scope, and explicitly requests
the action on each one.

## Why

- An agent can use a configured allow to clean up its own work without gaining permission to write
  into another agent's work.
- In the 2026-10-06 replay, containment and one of Jev's deny rules together stopped all 96
  catastrophic cases and 39 of 452 samples of real traffic. Containment alone missed 23 catastrophic
  cases when the replay ignored Jev's decisions.

## Rejected alternatives

| Option | Why not |
| ------ | ------- |
| Give Jev the task scope findings as evidence | Jev still allowed eight or nine catastrophic cases in the 2026-10-06 replay. |
| Make every containment denial final | Without judge review, the check also blocked actions the user had explicitly requested. |
