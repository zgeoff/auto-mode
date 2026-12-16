# 0009: A core library and one Claude Code mod

- Date: 2026-10-07
- Decided by: the owner
- Status: decided

## Decision

Support only Claude Code as a harness, through one mod. Developers can call the auto-mode core
library from other software. The mod passes the session key and the last direct user message to
auto-mode. auto-mode reads no transcript. The mod uses auto-mode to judge only tool calls that
Claude Code would ask the user to approve. Treat Claude Code's existing allows and denies as final.

See [how the mod handles permission prompts](../architecture/overview.md#the-permission-prompt).

## Why

- In October 2026, users could run a wide range of models in Claude Code and use the same mod with
  each model. The other two harnesses under consideration had their own auto modes.
- The mod uses each prompt's source to distinguish a message the user typed from text a tool
  relayed. A hook that reads the transcript has less information about who wrote the text.

## Rejected alternatives

| Option                                  | Why not                                                                                                       |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Keep the hook that reads the transcript | The hook mistook text a tool relayed for a message from the user.                                             |
| Keep support for three harnesses        | Users could run many models in Claude Code in October 2026. The other two harnesses had their own auto modes. |
