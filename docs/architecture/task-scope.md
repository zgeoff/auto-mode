# Task scope

Auto-mode combines the action's checkout, the task's declared scope and the resources the recorder
verified for the session. It checks worktree paths, branches and pull requests separately for
ownership. The checkout's worktree can be in scope even when its branch is protected. When auto-mode
finds a write outside that scope, it can deny the call by naming the target. An agent can use a
declared reply channel to report back to a particular recipient if the reply passes the check on its
contents.

```mermaid
flowchart LR
    Bash["Finished Bash call"] --> Record["Scope recorder"]
    Record -->|Verified additions| Session["Session scope"]
    Session --> Scope["Task scope for the call"]
    Checkout["Action checkout"] --> Scope
    Launcher["Launcher declaration"] --> Scope
    Globs["Configured path globs"] --> Scope
    Scope --> Writes["Containment check"]
    Scope --> Replies["Reply shortcut"]
```

The launcher starts the session and declares which resources the session can use.

See [target evidence](./target-evidence.md) for how auto-mode identifies what a call reaches,
[session state](./session-state.md) for how invocations share the recorded scope, and
[decision order](./decision-order.md) for where containment and the shortcuts run.

## Scope sources

At the containment stage, auto-mode builds scope from enabled sources. By default it includes the
worktree it identifies for the working directory, or the working directory itself if it finds none,
along with any identified checked-out branch, the session's records and the launcher declaration.
Set `scopeSources` to replace those defaults. Auto-mode adds paths from globs only when you
configure them. A broad glob can include worktrees the task would otherwise have to own by name.

Auto-mode reads the launcher declaration from `AUTO_MODE_SCOPE_FILE`. Keep that file outside the
agent's control, because auto-mode accepts the launcher's declared paths and reply channels as
authority. The classifier skips an absent declaration. If the classifier cannot read the file or the
file does not match the versioned format, the classifier skips the entire declaration and reports
why. Auto-mode assembles scope from files, including checkout metadata. To assemble scope, it runs
`git` only to read the branches of a repository that uses the reftable format, and it never queries
the forge.

When assembling scope, include declared and recorded worktree paths across repositories. Include
declared and recorded branches only when their Git metadata matches the action's shared repository.
Auto-mode drops the known default branch and branches matching `protectedBranches` after joining the
sources. If auto-mode cannot identify the default branch, it drops the built-in names for common
shared branches. When sources name the same pull request, use the head from the later source.
Include the pull request in scope only if the action checkout has a remote for the pull request's
repository and you still list its head branch as owned.

## Session activity

After a matching `Bash` call returns without a permission denial, the mod uses `auto-mode record` to
verify the creation if the mod has the call ID, session ID and working directory. The containment
check reports a recognized shell invocation of the recorder as a credential finding because the
recorder can add to session scope. Treat the command and its output as claims. A call can print a
pull request that existed before the call, and a branch command can reset an existing branch. The
recorder ignores invalid requests and calls whose reported start time falls outside its recency
window. It writes verified additions under the session identity only when the session source is
enabled.

For a worktree, require a recently written Git link at the root of the checkout the command claims
to have added. Verify its branch separately. For a branch, require a creation entry in Git's branch
log and a local branch reference. Require both timestamps to be at or after the call's start,
allowing for clock precision. When the call waited for approval, count its start as no earlier than
the longest a call can run, because another session may have made what is older. For a pull request,
check that an address printed by the command belongs to a checkout remote and that the forge dates
the pull request's creation at or after the call's start, allowing for clock skew. Record the head
the forge reports so the claimed head cannot grant ownership of the pull request. Grant ownership
only for resources that pass verification.

## Writes outside scope

When the containment check finds an out-of-scope write, it can deny the call under
`Outside Task Scope` after collecting the findings. It also catches operations that ownership alone
cannot clear, such as discarding work with a hard reset onto another commit. The check may find
nothing if it cannot resolve a target. Calls that pass containment continue through classification.
If scope cannot be loaded at all, auto-mode skips containment and the shortcuts that require scope.

When a task owns a worktree, its scope includes the paths outside that worktree's `.worktrees`
directory. A nested target can be in scope through a declared path, configured glob or scratch path
even if the task does not own the worktree. The file-edit shortcut needs stronger evidence. It
checks the resolved target against owned worktrees and checks the requested and resolved paths for
sensitive locations. An edit can pass containment and still need model review, including when only a
declared path or a glob covers the target.

To check which pull request a call reaches, see
[push and forge destinations](./target-evidence.md#push-and-forge-destinations).

When the judge clears a finding, apply the grant only to the call under review. See
[which containment denials the judge can review](./decision-order.md#containment-denials-the-judge-can-review).

## Replies to a declared recipient

For an MCP call, the containment check skips the remote-write finding when the tool, input field and
recipient exactly match the [declared reply channel](../guides/scope-file.md#the-format). Use the
reply shortcut only if the tool, field and recipient match and you find no secrets when you scan the
full input.

If you configure denies and enable model classification, auto-mode sends qualifying replies to Jev.
Omit only the shipped `Outbound Communication` rule and keep the configured denies.
