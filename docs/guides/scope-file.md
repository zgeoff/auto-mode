# Declaring a session's scope

When you launch Claude Code for a task, you can declare the paths, checkouts, branches and pull
requests you prepared for that session. Write one JSON file per session and pass its absolute path
in `AUTO_MODE_SCOPE_FILE`. If another agent started the session, you can include a reply channel for
reporting back to that agent. Auto-mode includes the declaration in
[task scope](../architecture/task-scope.md#scope-sources) when the `launcher` source is enabled, as
it is by default.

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
set `repo` for every extra branch.

For a pull request, use the repository's `owner/name`, the pull request number and its head branch.
If it lives outside GitHub, include its `url` so auto-mode can identify the host. Make sure the head
branch is in scope. See
[how auto-mode checks branch and pull request ownership](../architecture/task-scope.md#scope-sources).

In the example, auto-mode matches a `SendMessage` call only when `to` is exactly `planner`. A
matching reply can skip Jev if it passes the secret scan. If you configure denies and enable model
classification, auto-mode sends a qualifying reply to Jev. Jev checks those denies and skips the
shipped `Outbound Communication` rule. See
[replies to a declared recipient](../architecture/task-scope.md#replies-to-a-declared-recipient).

Declare reply channels only for sessions another agent starts. When you declare a reply channel,
auto-mode treats the session's opening prompt as delegated work, which cannot establish user
consent. If you set `scopeSources`, include the `launcher` kind to use the declared scope and reply
shortcut. Even with that source disabled, auto-mode checks the file when
[interpreting an opening prompt](../architecture/user-intent-evidence.md#the-opening-prompt).

## Write the file from your launcher

An agent that can change the file can grant itself scope.

1. Choose a directory the session can read and only the launcher controls. Keep it outside the
   session's writable paths, including shared scratch space such as `/tmp`.

   Auto-mode can discard the declaration if it reads a partial write.

2. Write the whole file under a temporary name in the same directory. Rename the temporary file to
   the final path.
3. Start Claude Code with `AUTO_MODE_SCOPE_FILE` set to the file's absolute path.
4. When scope changes, replace the file with the same write and rename procedure. Auto-mode reads
   the replacement when it next loads task scope.

   If you remove the file while the session is running, auto-mode skips the declaration on the next
   scope check.

5. After the session ends, remove its scope file.

## Recover a missing declaration

1. Check that the session inherited the absolute path in `AUTO_MODE_SCOPE_FILE`. Without that
   variable, auto-mode adds no launcher scope.
2. Check that the file exists and the session can read it. Auto-mode skips a missing file without a
   warning.
3. If you set `scopeSources`, check that it includes the `launcher` kind.
4. If auto-mode reports a scope file error on stderr, correct the named path or field. Auto-mode
   skips the whole declaration until you fix it. If the file contents failed validation, replace the
   file with the write and rename procedure.
