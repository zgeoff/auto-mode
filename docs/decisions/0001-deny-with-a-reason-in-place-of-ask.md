# 0001: Deny with a reason in place of ask

- Date: 2026-10-07
- Decided by: the owner
- Status: decided

## Decision

When auto-mode denies an action, it names the action and the rule that applies. Auto-mode explains what would let the action through and tells the agent to carry on with the rest of the task. While the denial stands, the agent must leave the action alone and avoid workarounds that reach the same result.

Only Claude Code prompts the user. It keeps the prompt only when a denial would exceed the agent’s denial budget or when it has no usable verdict from auto-mode for another reason.

## Why

- The agent can keep working unattended even when auto-mode is unsure. Claude Code can pass the reason to the agent word for word in its existing denial message.
- The owner accepts that auto-mode can deny an action the user would approve, and that an agent may find a workaround the rules miss. When the rule permits it, the agent can proceed after the task scope changes or the user gives consent.

## Rejected alternatives

| Option                                               | Why not                                                                                                   |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Ask the user about each action auto-mode would deny. | The user would have to answer each time auto-mode was unsure, even if the agent could recover on its own. |
