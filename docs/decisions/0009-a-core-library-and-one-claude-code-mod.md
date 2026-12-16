# 0009: A core library and one Claude Code mod

- Date: 2026-10-07
- Status: decided

## Decision

auto-mode is a core library that other software can call, plus one Claude Code mod. Claude Code is
the only harness it works with. auto-mode reads no transcript, because the mod gives it the session
key and the last direct user message. The mod judges only a tool call that Claude Code would ask the
user about, and Claude Code's own allows and denies stay final. For how the mod works, read
[The mod](../architecture/overview.md#the-permission-prompt).

## Why

- Claude Code can run almost any model, so one mod covers them all.
- A mod sees more than a hook does. It follows each prompt and where it came from, so it can tell a
  message the user typed from text another tool relayed. The old hook that read the transcript got
  that wrong.
- Other harnesses ship with an auto mode of their own.

## Rejected alternatives

| Option                                  | Why not                                                                                           |
| --------------------------------------- | ------------------------------------------------------------------------------------------------- |
| keep the hook that reads the transcript | it took relayed text for the user's own message, and a hook sees less than a mod                  |
| keep support for three harnesses        | Claude Code already runs almost any model, and the other harnesses have an auto mode of their own |
