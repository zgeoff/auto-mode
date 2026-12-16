# 0006: The task scope is a union of sources

- Date: 2026-10-07
- Updated: 2026-10-28
- Decided by: the owner
- Status: decided

## Decision

Auto-mode builds task scope from all of these sources.

- The worktree where the action runs and the branch checked out there.
- The worktrees, branches, and pull requests the session creates.
- The remotes of the checkout the action runs from.
- Path globs the user opts into through configuration.
- The scope file the launcher writes. Keep it outside the agent's control so the agent cannot expand
  its own scope.

When judging an action, auto-mode determines task scope from local files alone, even if the user
names a target in their last message. Auto-mode always excludes the default branch and protected
branches. The judge can confirm that the user asked for the action on a target they named in their
last message.

See [how auto-mode builds task scope](../architecture/task-scope.md#scope-sources).

## Why

- Auto-mode reads local files directly, so it can decide quickly without relying on other tools.
- Auto-mode blocked 57 of 452 calls sampled from real traffic when it used only the session's
  starting directory. Auto-mode let more legitimate work through with each additional source. With
  all sources, it blocked 31 calls and allowed no catastrophic cases (results recorded 2026-12-05).

## Rejected alternatives

| Option                                                     | Why not                                                                                                                                                                                                      |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Use the session's starting directory as its worktree.      | Auto-mode misses worktrees that earlier sessions or coordinating agents create.                                                                                                                              |
| Allow a target based on the user's mention alone.          | When the user gives only a name, auto-mode cannot tell whether they want to read from that location or write to it. With this option, auto-mode allowed a call it should have blocked (reported 2026-12-05). |
| Let the launcher declare worktrees without their branches. | Auto-mode still blocks a push from the main checkout.                                                                                                                                                        |
