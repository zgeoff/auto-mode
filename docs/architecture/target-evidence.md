# Target evidence

Auto-mode checks what the pending tool call could change. A shell command can change directories, a file edit can follow a link, and a forge call can specify another repository. Use facts about the request's working directory only for that directory. Leave targets that containment cannot identify for the model to consider if the call reaches the model.

Containment is the check that reports writes outside the task's scope. Jev is the model that evaluates the pending call against the rules.

See [task scope](./task-scope.md) for how auto-mode decides which targets belong to the task, and [decision order](./decision-order.md) for how findings affect the verdict.

## Shell write targets

Containment reads `Bash` commands without running them. Read options and operands according to the program and subcommand, because the same word can be a source, a destination or an option value. A copy writes to its destination. A move changes both the source and the destination. Check file redirections for writes even when the command itself reads. In a descriptor copy such as `2>&1`, the shell copies a descriptor without naming a file.

Resolve relative paths against the directory of the segment that uses them. A recognized `cd` changes the directory for later segments, and `git -C` changes it for that Git invocation. After a `cd`, treat the directory as unknown if the command contains a pipe operator or you cannot resolve the destination. Containment can still report findings for absolute paths and identifiable remote writes. Normalize path text and recognize home references at the start of a path. Leave general shell expansion to the shell.

Inspect the commands inside substitutions even when you cannot use their output to identify the outer command's target. A heredoc supplies inline input. Treat the body as a script when a recognized shell reads the heredoc as its script and the parser finds no outer command substitutions in the body. Follow descriptor copies and overwrites to find which input reaches the shell. Use the directory of the heredoc opener when you check substitutions that the outer shell runs.

A hard reset to an explicit commit other than `HEAD` or `@` can discard work. So can a recognized pipeline that passes a list of branches to a command that deletes them. For recognized `xargs` replacement options and plain literal words, check the fixed command when input cannot change or append to it. Use the local shell shortcut only when every segment qualifies, because containment can report findings for part of the command.

## File edit destinations

Containment compares the normalized path from the file tool. It also checks `MultiEdit`, which has no edit shortcut. In the edit shortcut, follow links in the normalized target and the in-scope worktree paths. For a new path, attach the part that does not exist to the real path of its existing ancestor. For a dangling link, the shortcut has no destination to compare.

Use the deepest in-scope worktree with the resolved target below its root. If you find a checkout at the destination, you may need to skip the shortcut even when the path lies inside that worktree. If you find no checkout, the shortcut can still use the in-scope path. Check for protected paths using both the normalized and resolved paths because either can point to a credential, hook or configuration file. For `Edit`, scan the replacement with the surrounding text from the resulting file so you can recognize a secret you would miss by scanning the value alone.

## Push and forge destinations

Containment checks the tracked execution directory separately from the destination of a push. Compare a named remote with the request checkout's remotes by name or repository identity. A refspec maps a source ref to a destination ref. Use its destination side. When containment uses `HEAD` as the push destination, including when the push omits a refspec, resolve it from the request's branch only if the command runs in the request's working directory. When the command changes directories, check paths in the tracked execution directory. Keep using the request checkout's remotes and the task's branch list.

Match pull request ownership by repository and number. For `gh pr`, read both from a recognized pull request URL. With a numeric selector, use the repository option if present. To infer the repository, require the checkout's remotes to agree on one repository. Read the selector as a positional argument after consuming recognized option values. For REST writes through `gh api`, look for a write method or body options without a method, and read the repository and number from a numbered issue or pull request route. Containment recognizes possible MCP writes from the tool name and reads supported repository and number fields from the input.

Use pull request ownership to clear a recognized comment or edit when it qualifies. Containment still reports `gh pr merge`. For a merge by branch, skip named-target review of the finding because the selector gives no pull request number. Skip that review when the caller uses `--admin`, even with a number.

## Checkout facts

Auto-mode reads Git metadata from disk. Stop discovery at the nearest Git entry so a nested checkout with broken metadata cannot inherit its parent's branch. In a linked worktree, read branch information from its own `HEAD`. When that file is readable, read the recorded default branch of `origin` from shared metadata. Treat the current branch as unknown when the head is detached. If the head is unreadable, auto-mode can still use remotes from shared metadata for scope. Skip discovery when `GIT_DIR`, `GIT_WORK_TREE` or `GIT_COMMON_DIR` is set.

Keep each lookup tied to its starting directory. Share facts about the request checkout between containment and Jev when available. For the file shortcut, look up the resolved destination's parent. When you pass repository context to Jev and the judge, describe the request's working directory and strip user information, query strings and fragments from standard remote URLs. Under `Default Branch Write`, Jev cannot infer the branch from a worktree path alone. When the call uses a different execution directory, an explicit destination or a Git override, look for evidence about the actual target. Apply the same rule when the pending action writes a script that will run Git later.

When checkout discovery succeeds, Jev uses the checkout's own root to select the MCP project. Read the server facts for the connection and the call's arguments for the target.

Jev compares overrides for the hooks directory and Lefthook config with the request checkout's baseline. Auto-mode reads the baseline from disk in Git's config precedence order. If auto-mode cannot read or handle the config, the baseline can be unknown. A directory change or checkout override can invalidate the comparison. Still count explicit hook switches as evidence. Keep the comparison local to the checkout so a path that preserves hooks in one worktree cannot clear a switch in another.
