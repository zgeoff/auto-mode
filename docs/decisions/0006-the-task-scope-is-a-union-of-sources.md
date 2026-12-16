# 0006: The task scope is a union of sources

- Date: 2026-10-07
- Updated: 2026-10-28
- Status: decided

## Decision

The task scope is everything these sources name:

- the action's worktree, and its branch unless that is the default branch;
- the worktrees, branches and pull requests the session created;
- the checkout's remotes;
- the path globs in config, which are off by default;
- the scope file that the program that started the session writes, and auto-mode never writes.

auto-mode reads the scope from files only, and never runs git or `gh` to find it. The default branch
and protected branches are never in scope. A target the user names in their last message isn't in
scope either, but the judge can confirm that the user asked for the action. For each source, read
[Task scope](../architecture/task-scope.md#scope-sources).

## Why

- auto-mode is meant to be self-contained. It judges each action from files it reads directly, so a
  decision is fast and depends on no other tool.
- The first design, with the session's first working directory as its home, stopped 57 of 452
  samples of real traffic. Each source added let more real work through, down to 31 stopped samples,
  and none let a catastrophic case through.

## Rejected alternatives

| Option                                                          | Why not                                                                                                                  |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| treat the session's first working directory as its own worktree | it misses a worktree that an earlier session or a coordinating agent made                                                |
| allow a target the user named, with no judge to check it        | a name alone can't tell a source to read from a target to write to, so a case that should have stayed denied got through |
| a launcher that names worktrees without their branches          | a push from the main checkout stays stopped                                                                              |

## Consequences

- Only a program that the agent can't change should write the launcher scope file.
- Store each session's scope on disk, keyed by session, because the mod loses its memory when Claude
  Code reloads it.

## Changes

- 2026-10-28 and 2026-10-29: auto-mode added the launcher scope file beside the atc launcher's
  session record ([#327](https://github.com/zgeoff/auto-mode/pull/327)), then dropped the atc record
  ([#340](https://github.com/zgeoff/auto-mode/pull/340)).
