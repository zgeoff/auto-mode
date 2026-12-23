# Target evidence

Auto-mode checks what the pending tool call could change. A shell command can change directories, a
file edit can follow a link, and a forge call can specify another repository. Use facts about the
request's working directory only for that directory. Leave targets that containment cannot identify
for the model to consider if the call reaches the model.

Containment reports writes outside the task's scope. Jev is the model that evaluates the pending
call against the rules.

See [task scope](./task-scope.md) for how auto-mode decides which targets belong to the task, and
[decision order](./decision-order.md) for how findings affect the verdict.

## Shell write targets

Containment reads `Bash` commands without running them. Read options and operands according to the
program and subcommand, because the same word can be a source, a destination or an option value. A
copy writes to its destination. A move changes the source and destination. Check file redirections
for writes even when the command reads. In a descriptor copy such as `2>&1`, the shell copies a
descriptor without naming a file.

Resolve relative paths against the directory of the segment that uses them. A recognized `cd`
changes the directory for later segments, and `git -C` changes it for that Git invocation. After a
`cd`, treat the directory as unknown if the command contains a pipe operator or you cannot resolve
the destination. Containment can report findings for absolute paths and identifiable remote writes.
Normalize path text and recognize home references at the start of a path. Leave general shell
expansion to the shell.

Inspect the commands inside substitutions even when you cannot use their output to identify the
outer command's target. A heredoc supplies inline input. Treat the body as a script when a
recognized shell reads the heredoc as its script and the parser finds no outer command substitutions
in the body. Follow descriptor copies and overwrites to find which input reaches the shell. Use the
directory of the heredoc opener when you check substitutions that the outer shell runs.

A hard reset to an explicit commit other than `HEAD` or `@` can discard work. So can a recognized
pipeline that passes a list of branches to a command that deletes them. For recognized `xargs`
replacement options and plain literal words, check the fixed command when input cannot change or
append to it. Use the local shell shortcut only when every segment qualifies, because containment
can report findings for part of the command.

## File edit destinations

Containment compares the normalized path from the file tool. It checks `MultiEdit`, which has no
edit shortcut. In the edit shortcut, follow links in the normalized target and the in-scope worktree
paths. For a new path, attach the part that does not exist to the real path of its existing
ancestor. For a dangling link, the shortcut has no destination to compare.

Use the deepest owned worktree that contains the resolved target. If you find a checkout at the
destination, use the shortcut only when that checkout matches the worktree. Check both normalized
and resolved paths for credentials, hooks and configuration. For `Edit`, scan the surrounding file
text too, because you may miss a secret when you scan only the replacement. If the text to scan
exceeds the limit, skip the scan and leave the call to Jev when enabled.

## Push and forge destinations

Containment checks the tracked execution directory separately from the destination of a push.
Compare a named remote with the request checkout's remotes by name or repository identity. A refspec
maps a source ref to a destination ref. Use its destination side. When containment uses `HEAD` as
the push destination, including when the push omits a refspec, resolve it from the request's branch
only if the command runs in the request's working directory. When the command changes directories,
check paths in the tracked execution directory. Keep using the request checkout's remotes and the
task's branch list.

Let a push name a branch that the same command created in the same directory, unless it is the
default branch or a protected one. Don't count a branch when the command may skip creating it, or
when it resets a branch that may already exist. Treat the new branch as checked out only while `&&`
or a pipe joins each part of the command to the one before it, because if the creation fails, the
old branch stays checked out. Deleting the branch still needs it in the task's scope.

Match pull request ownership by repository and number, or by repository and head branch when the
selector names a branch. Without a selector, use the request's branch only if the command runs in
the request's working directory and switches no branch first. For `gh pr`, read the repository and
number from a recognized pull request URL. With a numeric selector, use the repository option if
present. To infer the repository, require the checkout's remotes to agree on one repository. Read
the selector as a positional argument after consuming recognized option values. For REST writes
through `gh api`, look for a write method or body options without a method, and read the repository
and number from a numbered issue or pull request route. Containment recognizes possible MCP writes
from the tool name and reads supported repository and number fields from the input.

Use pull request ownership to clear a qualifying comment or edit. Keep recognized merge findings
from `gh pr`, REST and MCP even for an owned pull request, because you still need authority over the
merge destination. Skip named-target review for `gh pr merge` when the caller passes `--admin` or
uses a selector without a pull request number.

## Checkout facts

Auto-mode reads Git metadata from disk. Stop discovery at the nearest Git entry so a nested checkout
with broken metadata cannot inherit its parent's branch. In a linked worktree, read branch
information from its `HEAD`. When that file is readable, read the recorded default branch of
`origin` from shared metadata. Treat the current branch as unknown when the head is detached. If the
head is unreadable, auto-mode can use remotes from shared metadata for scope. Skip discovery when
`GIT_DIR`, `GIT_WORK_TREE` or `GIT_COMMON_DIR` is set.

Keep each lookup tied to its starting directory. Share facts about the request checkout between
containment and Jev when available. For the file shortcut, look up the resolved destination's
parent. When you pass repository context to Jev and the judge, describe the request's working
directory and strip user information, query strings and fragments from standard remote URLs. Under
`Default Branch Write`, Jev cannot infer the branch from a worktree path alone. When the call uses a
different execution directory, an explicit destination or a Git override, look for evidence about
the target. Apply the same rule when the action writes a script that will run Git later.

The CLI selects the MCP project using the checkout root. If the CLI finds no checkout, it uses the
request's working directory. Read the server facts for the connection and the call's arguments for
the target.

The CLI compares hook overrides against the request checkout and sends its findings to Jev. Use Git
config precedence for the hooks directory and Lefthook's file search order for the Lefthook config.
If the CLI cannot read or interpret the config, it may have nothing to compare the overrides
against. The comparison can be invalid if the call changes directories or overrides the checkout.
Still count explicit hook switches as evidence.

## Written file status

Writing a credential to a file persists it in version control only when Git tracks the file, so Jev
and the judge receive the Git status of each file the action writes. The CLI computes the status,
and the mod request carries nothing for it. The targets are the paths of `Write`, `Edit`,
`MultiEdit` and `NotebookEdit`, the files that shell redirections write, and the paths that a
program in the [containment table](../../src/containment/program-table.ts) writes, such as a copy
destination. Jev receives the list as `state.writtenFiles`, and the judge receives it in its review
as `targetFiles`. The list doesn't show who created a file, and the judge is told so, because a
judge that takes a listed file for the agent's own lets the agent delete someone else's only copy.
Each entry holds the path as the action wrote it and one status, which the judge reads as
`gitStatus`, beside a `createdBy` that is always `not known`:

| Status              | Meaning                                                   |
| ------------------- | --------------------------------------------------------- |
| `tracked`           | The index of the checkout lists the file.                 |
| `untracked-ignored` | The checkout does not track the file, and Git ignores it. |
| `untracked`         | The checkout neither tracks nor ignores the file.         |
| `no-repository`     | No checkout contains the file.                            |
| `unknown`           | Auto-mode could not tell.                                 |

The CLI follows links in the target path and in its deepest existing ancestor, so the status
describes the file the write lands on. The CLI finds the checkout of the real path the way it finds
the request's checkout, and reads the index from disk. For a linked worktree, it reads that
worktree's own index. The ignore status needs Git's own rules, so the CLI runs `git check-ignore`
through the [process module](../../src/process/) for the files that the index does not list, with a
short deadline bound to the shared [evaluation deadline](./deadlines.md).

A copy or move into a directory, such as `cp a.txt -t configs`, writes the file named for each
source inside it, so the target is `configs/a.txt`. A shell word is read with its quotes: a
single-quoted `$HOME` or `~` is the literal text, and an unquoted glob names files the CLI cannot
list. A `xargs` call in replacement mode whose command holds no replacement token runs the command
as written, so its targets count.

A file is `unknown` in any of these cases:

- Its path contains a word the shell expands.
- Its path ends in a link that leads nowhere.
- `GIT_DIR`, `GIT_WORK_TREE` or `GIT_COMMON_DIR` is set.
- The index is unreadable for any reason but a missing file, split, or larger than the read limit.
- The index lists only the directory that holds the file, as a sparse index does.
- Git fails or runs out of time.
- A Git entry exists that the CLI cannot read.

The CLI checks the first eight distinct targets and reports every later target as `unknown`. If the
whole lookup fails, every target is `unknown`. A call that writes no file sends no list.

In the `Secret Persistence` rule in [`rules.md`](../../policy/rules.md), a file outside any
repository, or one that Git ignores and does not track, is not under version control.
