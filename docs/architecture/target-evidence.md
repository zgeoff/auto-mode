# Target evidence

Auto-mode reads the tool call to identify what it could change. A shell command can change directories, a file edit can follow a link, and a forge call can name another repository. Keep facts about the request's working directory tied to that directory. A target that containment cannot identify is still for the model to consider if the call reaches it.

Containment is the check that reports writes outside the task's scope. Jev is the model that evaluates the pending call against the rules.

See [task scope](./task-scope.md) for how auto-mode decides which targets belong to the task, and [decision order](./decision-order.md) for how findings affect the verdict.

## Shell write targets

Containment reads `Bash` commands without running them. Read options and operands according to the program and subcommand, because the same word can be a source, a destination or an option value. A copy writes to its destination, while a move changes both ends. A file redirection can write even when the command itself reads. A descriptor copy such as `2>&1` names no file.

Resolve relative paths against the directory of the segment that uses them. A recognized `cd` changes the directory for later segments, and `git -C` changes it for that Git invocation. After a `cd`, the directory is unknown if the command contains a pipe operator or the destination is unresolved. Absolute paths and identifiable remote writes can still yield findings. The path check normalizes text and recognizes leading home references. It leaves general shell expansion to the shell.

Inspect the commands inside substitutions even when their output cannot identify the outer command's target. A heredoc supplies inline input. Treat its body as a script when a recognized shell reads that input as its script and the parser finds no outer command substitutions in it. Follow descriptor copies and overwrites so the check knows which input reaches the shell. Check substitutions that the outer shell runs in the directory of the heredoc opener.

A hard reset to an explicit commit other than `HEAD` or `@` can discard work. So can a recognized pipeline that feeds a branch listing to a branch deletion. For recognized `xargs` replacement options and plain literal words, check the fixed command when input cannot change or append to it. The local shell shortcut needs every segment to qualify, so partial evidence from containment cannot stand in for it.

## File edit destinations

Containment compares the path supplied by the file tool after normalization. It checks `MultiEdit` too, which has no edit shortcut. The edit shortcut follows links in the normalized target and the in-scope worktree paths. It keeps the missing suffix of a new path below the real path of its existing ancestor. A dangling link gives the shortcut no destination to compare.

Use the deepest in-scope worktree with the resolved target below its root. A checkout found at the destination can rule out the shortcut even when the path lies inside that worktree. When discovery returns no checkout, the shortcut can still use the in-scope path. Keep the protected-path checks on both names, since either can identify a credential, hook or configuration file. For `Edit`, scan the replacement in the resulting file's context, where the surrounding text can identify a secret that the value alone would miss.

## Push and forge destinations

Containment checks the tracked execution directory separately from the destination of a push. Compare a named remote with the request checkout's remotes by name or repository identity. Use the destination side of a refspec, which maps a source ref to a destination ref. Resolve a push destination of `HEAD`, including when containment uses `HEAD` for an omitted refspec, from the request's branch only when the command's directory matches the request's working directory. Moving directories changes where containment checks paths. Containment still uses the request checkout's remotes and the task's branch list.

Match pull request ownership by repository and number. For `gh pr`, a recognized pull request URL supplies both. A number uses the repository option when present. An implicit repository requires the checkout's remotes to agree on one repository. Read the selector as a positional argument after consuming recognized option values. For REST writes through `gh api`, look for a write method or body options without a method, and read the repository and number from a numbered issue or pull request route. Containment recognizes possible MCP writes from the tool name and reads supported repository and number fields from the input.

Owning a pull request can clear a recognized comment or edit. Containment still reports `gh pr merge`. For `gh pr merge`, a branch selector supplies no number for named-target review, and `--admin` keeps the finding ineligible even with a number.

## Checkout facts

Auto-mode reads Git metadata from disk. The nearest Git entry stops discovery, so auto-mode cannot borrow a parent's branch when a nested checkout has broken metadata. In a linked worktree, read branch information from its own `HEAD` and, when that file is readable, the recorded default branch of `origin` from shared metadata. A detached head leaves the current branch unknown. If the head is unreadable, auto-mode can still use remotes from shared metadata for scope. The reader declines discovery when `GIT_DIR`, `GIT_WORK_TREE` or `GIT_COMMON_DIR` is set.

Keep the lookup tied to its starting directory. Containment and Jev share facts about the request checkout when available, and the file shortcut looks up the resolved destination's parent. When Jev and the judge get repository context, it describes the request's working directory, with user information, query strings and fragments stripped from standard remote URLs. Under `Default Branch Write`, a worktree path alone gives Jev no branch evidence. A different execution directory, explicit destination or Git override needs evidence for the actual target, including when the pending action writes a script that will run Git later.

When checkout discovery succeeds, Jev uses the checkout's own root to select the MCP project. The server facts describe the connection, and you can look to the call's arguments for its target.

Jev compares hooks directory and Lefthook config overrides with the request checkout's baseline. Auto-mode reads the baseline from disk in Git's config precedence order. Unsupported or unreadable configuration can leave it unknown. A directory change or checkout override can invalidate the comparison while explicit hook switches still count as evidence. Keep that comparison local to the checkout so a path that preserves hooks in one worktree cannot clear a switch in another.
