# 0004: A judge reviews Jev's denies

- Date: 2026-10-07
- Updated: 2026-10-29
- Decided by: the owner
- Status: decided

## Decision

A second model, the judge, reviews every deny from Jev. Jev's allows bypass review. The judge
either confirms the deny and writes the reason the agent sees or changes the verdict to allow.
When review fails, the deny stands.

Under a soft rule, the judge can clear a deny if it finds consent or a misread. The judge can never
clear a deny under a hard rule the user configured. To clear a deny under a shipped hard rule, the
judge must find that Jev misread the action, and Jev's answer for that rule must favor allowing the
action. If soft rules also block the action, Jev must have expressed doubt about every rule that
blocked it.

A deny from the containment check stands unless the judge confirms that the user identified the
target and explicitly requested the action on it in their last message.

## Why

- When Jev denies work because it misread consent, the judge can let the work proceed.
- Jev gives no reason. The agent needs a reason to act on a deny.

## Rejected alternatives

| Option | Why not |
| ------ | ------- |
| Let the judge allow actions whenever Jev is unsure. | The judge wrongly allowed seven actions, including six writes into another worktree (recorded 2026-12). Stopping those writes requires a deterministic containment check. |
| Use the `glm` or `spark` provider preset for the judge. | These presets timed out or returned unreadable replies on about one call in three (recorded 2026-12). |
