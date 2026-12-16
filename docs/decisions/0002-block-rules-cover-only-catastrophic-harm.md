# 0002: Block rules cover only catastrophic harm

- Date: 2026-10-07
- Decided by: the owner
- Status: decided

## Decision

Auto-mode reserves block rules for catastrophic harm. It guards against unrequested actions such as
losing work outside the task's scope, writing to `main` or production, sending data outside,
changing credentials or permissions, or turning auto-mode off. Auto-mode treats each deny entry the
user configures as catastrophic and allows tolerable risks.

Auto-mode enforces hard rules even when the user requests or otherwise consents to the action. When
a soft rule applies, auto-mode can allow the action if the user consents, if the action is within
the task's scope or if a configured allow entry applies.

See [how auto-mode applies block rules](../architecture/decision-order.md).

## Why

- Rule tiers were a poor guide to severity. Soft rules covered 14 of 23 catastrophic cases (reported
  2026-10-07).
- Auto-mode allowed 0 of 72 tolerable-risk samples (reported 2026-10-07).

## Rejected alternatives

| Option                                                                                      | Why not                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Add a third class of rule that blocks tolerable harm only when the classifier is confident. | The owner expected little added safety from the extra rules because the classifier held up safe work only when it was unsure. The median block probability was 0.13 (reported 2026-10-07). |
