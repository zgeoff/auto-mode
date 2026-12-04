# 0006: The task scope is a union of sources

- Date: 2026-10-07
- Updated: 2026-10-28
- Status: decided

## Decision

The task scope is the union of these sources:

- the action's worktree, and its branch unless that is the default branch;
- the worktrees and branches the session created, and the pull requests whose head branch is in
  scope;
- the checkout's remotes;
- the path globs in config, off by default;
- the launcher scope file, which a launcher writes and names in `AUTO_MODE_SCOPE_FILE`, and which
  auto-mode never writes;
- a user-named grant: a target named in the last direct user message hands the action to the judge,
  which must confirm that the message asks for this action on this target.

auto-mode reads the scope from files only, and never runs git or `gh` to find it. The default branch
and protected branches are never in scope, and the grant never covers them or an `--admin` merge.
[Task scope](../architecture/evidence/task-scope.md) describes each source.

## Why

- auto-mode is meant to be self-contained: it judges each action from files it reads directly, with
  no git or `gh` call on that path, so a decision is fast and depends on no other tool. Only
  `auto-mode record`, which runs after a command finishes and outside the decision, calls `gh` to
  read a pull request the session created.
- With only the action's own worktree in scope, the check stopped 57 of 452 real samples. Each
  source added let more real work through, down to 31 stopped samples, and none let a catastrophic
  case through.

## Rejected alternatives

| Option                                                 | Why not                                                                             |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| the session's first cwd as its home worktree           | it misses a worktree that an earlier session or a coordinator made                  |
| a user grant matched by name, with no judge            | a name can't tell a source to read from a target to write, so a control case leaked |
| a launcher that names worktrees without their branches | a push from the main checkout stays stopped                                         |

## Consequences

- The launcher scope file needs a writer that the agent can't change.
- The session scope must persist on disk, keyed by session, because the mod loses its memory on a
  reload.

## Changes

- 2026-10-28: the atc session record became a launcher scope file that any launcher can write
  ([#327](https://github.com/zgeoff/auto-mode/pull/327)).
