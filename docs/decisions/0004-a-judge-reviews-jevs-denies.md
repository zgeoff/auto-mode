# 0004: A judge reviews Jev's denies

- Date: 2026-10-07
- Updated: 2026-10-29
- Decided by: the owner
- Status: decided

## Decision

A second model, the judge, reviews every deny from Jev. Jev's allows take effect without review. The
judge can change the verdict to allow. If the judge confirms the deny, it writes the reason the
agent sees. When review fails, the deny stands.

Under a soft rule, the judge can clear a deny if it finds consent or finds that Jev misread the
action. The judge can never clear a deny under a hard rule the user configured. Under a shipped hard
rule, the judge can clear a deny only if it finds that Jev misread the action and Jev's answer for
that rule favors allowing the action. If soft rules also block the action, Jev must have expressed
doubt about every rule that blocked it.

The judge can clear a deny from the containment check only if it confirms that the user identified
the target and explicitly requested the action on that target in their last message.

See [how the judge reviews denials](../architecture/decision-order.md).

## Why

- When Jev denies work because it misread consent, the judge can let the work proceed.
- Jev gives no reason. The agent needs a reason to act on a deny.

## Rejected alternatives

| Option                                                  | Why not                                                                                                                                                                   |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Let the judge allow actions whenever Jev is unsure.     | The judge wrongly allowed seven actions, including six writes into another worktree (recorded 2026-12). Stopping those writes requires a deterministic containment check. |
| Use the `glm` or `spark` provider preset for the judge. | With these presets, about one call in three timed out or returned an unreadable reply (recorded 2026-12).                                                                 |
