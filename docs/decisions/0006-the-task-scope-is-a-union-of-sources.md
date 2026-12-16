# 0006: The task scope is a union of sources

- Date: 2026-10-07
- Updated: 2026-10-28
- Decided by: the owner
- Status: decided

## Decision

Auto-mode combines all of the following sources to determine task scope.

- The worktree the action runs from and that worktree's branch.
- The worktrees, branches, and pull requests the session creates.
- The remotes of the checkout the action runs from.
- Path globs the user opts into through configuration.
- The scope that the program starting the session declares.

When judging an action, auto-mode uses only local files to determine scope. It always excludes the
default branch and protected branches. Auto-mode keeps task scope unchanged when the user names a
target in their last message. The judge can confirm that the user asked for the action on that target.

## Why

- Reading local files directly keeps decisions fast and independent of other tools.
- Auto-mode blocked 57 of 452 calls sampled from real traffic when it used only the session's
  starting directory. Auto-mode let more legitimate work through with each additional source.
  With all sources, it blocked 31 calls and allowed no catastrophic cases (results recorded
  2026-12-05).

## Rejected alternatives

| Option | Why not |
| --- | --- |
| Use the session's starting directory as its worktree. | Auto-mode misses worktrees that earlier sessions or coordinating agents create. |
| Allow a target based on the user's mention alone. | Auto-mode cannot tell from a name alone whether the user means a source to read or a target to write to. With this option, auto-mode allowed a call it should have blocked (reported 2026-12-05). |
| Let the launcher declare worktrees without their branches. | Auto-mode still blocks a push from the main checkout. |
