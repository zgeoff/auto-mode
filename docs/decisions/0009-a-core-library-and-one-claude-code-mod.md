# 0009: A core library and one Claude Code mod

- Date: 2026-10-07
- Status: decided

## Decision

auto-mode is a core library that other software can call, plus one Claude Code mod. Claude Code is
the only harness it targets. auto-mode reads no transcript: the mod supplies the session key and the
last direct user message. The mod judges only a call that Claude Code would prompt for, and Claude
Code's own allows and denies stay final.

## Why

- Reading the transcript in a hook took relayed text for a direct user message.

## Rejected alternatives

| Option                                       | Why not                                                                                                                               |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| keep the hook path that reads the transcript | removing it removes the relay bug, where the hook read relayed text as the user's own message                                         |
| keep support for three harnesses             | Codex and Muse each have their own harness with a built-in auto mode, and won't use auto-mode; Muse can still use the Claude Code mod |
