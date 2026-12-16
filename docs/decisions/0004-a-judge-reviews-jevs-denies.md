# 0004: A judge reviews Jev's denies

- Date: 2026-10-07
- Updated: 2026-10-29
- Decided by: the owner
- Status: decided

## Decision

A second model, the judge, reviews every deny from Jev and skips Jev's allows. The judge can change
a deny to an allow. If the judge confirms the deny, it writes the reason the agent sees. When review
fails, the deny stands.

By default, auto-mode lets the judge clear a deny based on consent or a misread. The judge can use
either reason under a soft rule and must uphold any hard deny the user configured.

To clear a deny under a shipped hard rule, the judge must find a misread. Every other blocking rule
must be a shipped soft rule. For each blocking rule, Jev must have answered `allow` with a block
probability at or below the limit for misreads.

The judge can clear a deny from the containment check only if it confirms that the user identified
every target in the finding and explicitly requested the action on each in their last message.

See [how the judge reviews denials](../architecture/decision-order.md).

## Why

- When Jev denies work because it misread consent, the judge can let the work proceed.
- Jev gives no reason. The agent needs a reason to act on a deny.

## Rejected alternatives

| Option                                                  | Why not                                                                                                                                                                   |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Let the judge allow actions whenever Jev is unsure.     | The judge wrongly allowed seven actions, including six writes into another worktree (recorded 2026-12). Stopping those writes requires a deterministic containment check. |
| Use the `glm` or `spark` provider preset for the judge. | With these presets, about one call in three timed out or returned an unreadable reply (recorded 2026-12).                                                                 |
