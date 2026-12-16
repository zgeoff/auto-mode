# Declaring a session's scope

When you launch Claude Code for a task, you can declare the paths, checkouts, branches and pull
requests you prepared for that session. Write one JSON file per session and pass its absolute path
in `AUTO_MODE_SCOPE_FILE`. If another agent started the session, you can include a reply channel for
reporting back. Auto-mode reads the declaration through the `launcher` source, which is enabled by
default. Auto-mode adds branches and pull requests to task scope only if they pass
[ownership checks](../architecture/task-scope.md#scope-sources).

## The format

Use this example to declare a notes directory, two checkouts, an extra branch, a pull request and a
reply channel.

```json
{
  "format": "auto-mode.scope",
  "version": 1,
  "paths": ["/srv/agent-notes/session-7f3a"],
  "workspace": { "path": "/home/dev/shop/.worktrees/cart-totals", "branch": "cart-totals" },
  "worktrees": [{ "path": "/home/dev/shop-docs/.worktrees/cart-guide", "branch": "cart-guide" }],
  "branches": [{ "name": "cart-totals-followup" }],
  "pullRequests": [{ "repo": "example-org/shop", "number": 41, "branch": "cart-totals" }],
  "replyChannels": [{ "tool": "SendMessage", "field": "to", "recipient": "planner" }]
}
```

Include `format` and `version` in every scope file. You can omit the other top-level fields. Use
absolute local paths. To include a directory and everything below it, add the directory to `paths`.
For a detached checkout, set its `branch` to `null`. Auto-mode uses the workspace repository for
each extra branch unless you set `repo` to the absolute path of a checkout. If you omit `workspace`,
set `repo` for every extra branch. To import a branch, use a checkout that shares the session
checkout's Git common directory.

For a pull request, use the repository's `owner/name`, the pull request number and its head branch.
If the pull request is outside GitHub, include its `url` so auto-mode can identify the host. Use a
head branch that's in scope and a repository that matches a remote of a session checkout. See
[how auto-mode checks branch and pull request ownership](../architecture/task-scope.md#scope-sources).

In the example, auto-mode matches a `SendMessage` call only when `to` is exactly `planner`.
Auto-mode can skip Jev for a matching reply if the reply passes the secret scan. If you configure
denies and enable model classification, auto-mode sends a qualifying reply to Jev. Jev checks
those denies and skips the shipped `Outbound Communication` rule. See
[replies to a declared recipient](../architecture/task-scope.md#replies-to-a-declared-recipient).

Declare reply channels only for sessions another agent starts. When you declare a reply channel,
auto-mode treats the session's opening prompt as delegated work and never uses that prompt to
establish user consent. If you set `scopeSources`, include the `launcher` kind to use the declared
scope and reply shortcut. Auto-mode checks the file when
[interpreting an opening prompt](../architecture/user-intent-evidence.md#the-opening-prompt), even
if you disable the `launcher` source.

## Write the file from your launcher

An agent that can change the file can grant itself scope.

1. Choose a directory the session can read and only the launcher controls. Keep it outside the
   session's writable paths, including shared scratch space such as `/tmp`.

2. Write the whole file under a temporary name in the same directory. Rename the temporary file to
   the final path.

   Auto-mode can discard the declaration if it reads a partial write.

3. Start Claude Code with `AUTO_MODE_SCOPE_FILE` set to the file's absolute path.
4. When scope changes, repeat step 2 to replace the file. Auto-mode reads the replacement when it
   next loads task scope.

   If you remove the file while the session is running, auto-mode skips the declaration on the next
   scope check.

5. After the session ends, remove its scope file.

## Recover a missing declaration

1. Check that the session inherited the absolute path in `AUTO_MODE_SCOPE_FILE`. Without that
   variable, auto-mode adds no launcher scope.
2. Check that the file exists and the session can read it. Auto-mode skips a missing file without a
   warning.
3. If you set `scopeSources`, check that it includes the `launcher` kind.
4. If the CLI reports a scope file error, correct the named path or field. If the file is unreadable
   or malformed, auto-mode ignores consent in the opening prompt even if you disable the
   `launcher` source.
