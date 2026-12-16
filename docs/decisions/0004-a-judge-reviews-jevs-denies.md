# 0004: A judge reviews Jev's denies

- Date: 2026-10-07
- Updated: 2026-10-29
- Decided by: the owner
- Status: decided

## Decision

A second model, the judge, reviews every deny from Jev. It never reviews Jev's allows. The judge can
change the verdict to allow. If the judge confirms the deny, it writes the reason the agent sees.
When review fails, the deny stands.

The configuration accepts consent and misread overturns by default. Under a soft rule, the judge can
clear a deny on either basis. A configured hard deny always stands. The judge can clear a deny under
a shipped hard rule only as a misread. Every other blocking rule must be a shipped soft rule. For
every blocking rule, Jev must have answered `allow` with a block probability at or below the misread
limit.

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
