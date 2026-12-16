# Task scope

Auto-mode combines the action's checkout, the task's declared scope and the resources the
recorder verified for the session. It checks ownership separately for worktree paths, branches and
pull requests, so a checkout can contribute its worktree even when its branch is protected.
When auto-mode finds a write outside that scope, it can deny the call by naming the target. A
declared reply channel lets a session report back to a particular recipient, subject to a check of
what the call sends.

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

The launcher is the program that starts the session and declares the resources it can use. A reply
channel names a tool, the input field that addresses the recipient and the exact recipient.

See [target evidence](./target-evidence.md) for how auto-mode identifies what a call reaches,
[session state](./session-state.md) for how invocations share the recorded scope, and
[decision order](./decision-order.md) for where containment and the shortcuts run.

## Scope sources

Auto-mode builds scope for the pending call from the enabled sources. By default it includes the
worktree it identifies for the working directory, or the working directory itself if it finds none,
along with any identified checked-out branch, the session's records and the launcher declaration.
A configured `scopeSources` registry replaces those defaults. Path globs add scope only when
configured, so a broad glob can give a task access to worktrees it would otherwise have to own by
name.

Auto-mode reads the launcher declaration from `AUTO_MODE_SCOPE_FILE`. Keep that file outside the
agent's control, because auto-mode accepts the launcher's declared paths and reply channels as
authority. The classifier skips an absent declaration. If the file is unreadable or fails the
versioned format, the classifier skips the entire declaration and reports why. Scope assembly reads
files, including checkout metadata, without running `git` or querying the forge.

When assembling scope, include declared and recorded worktree paths across repositories. Include
declared and recorded branches only when their Git metadata matches the action's shared repository.
Auto-mode drops the known default branch and branches matching `protectedBranches` after joining the
sources. If auto-mode cannot identify the default branch, it drops the built-in names for common
shared branches. When sources name the same pull request, the later source supplies its head. The
resulting scope owns that request only if the action checkout has a remote for its repository and
the head survives the branch checks.

## Session activity

After a matching `Bash` call returns without a permission denial, the mod asks `auto-mode record` to
verify the creation if it has the call ID, session ID and working directory. Containment treats a
recognized shell invocation of the recorder as a credential finding, because the recorder can add to
session scope. Treat the command and its output as claims. A finished call can print a pull request
that already existed, and a branch command can reset an existing branch. The recorder ignores
invalid requests and calls whose reported start time falls outside its recency window. It writes
verified additions under the session identity only when the session source is enabled.

For a worktree, require a recently written Git link at the root of the checkout the command claims
to have added. Verify its branch separately. For a branch, require both a creation entry in Git's
branch log and a local branch reference, both dated at or after the call's start, allowing for clock
precision. For a pull request, check that an address printed by the command belongs to a checkout
remote and that the forge dates its creation at or after the call's start, allowing for clock skew.
Record the head the forge reports, so the claimed head cannot grant ownership of the request. A
failed check contributes no ownership for the resource it was checking.

## Writes outside scope

When the check finds an out-of-scope write, it can deny the call under `Outside Task Scope` after
collecting the findings.
It also catches operations that ownership alone cannot clear, such as discarding
work with a hard reset onto another commit. An unresolved target can leave the check without a
finding, so passing containment still leaves the call to the rest of classification. If scope cannot
be loaded at all, auto-mode skips containment and the shortcuts that require scope.

Owning a worktree covers its paths outside its `.worktrees` directory. Declared paths,
configured globs and scratch paths can cover a nested target independently of worktree ownership.
The file-edit shortcut needs stronger evidence. It checks the resolved target against owned
worktrees and checks the requested and resolved paths for sensitive locations. An edit can pass
containment and still need model review, including when its only path grant is a declared path or
a glob.

For a recognized pull request edit or comment, the check uses the repository selector as well as
the number. A number without a repository identifies an owned request only when the checkout's
remotes identify a single repository. A recognized `gh pr merge` still produces a finding even
for an owned request, because ownership of the head gives no authority over the merge destination.

The current direct user message can put a containment denial before the judge if it names all the
targets and the findings permit consent. Some findings, such as credential writes and pushes to
protected branches, cannot be cleared this way. The judge must confirm that the user asked for the
operation on those targets, since naming a source to read can satisfy the local name check. Clearing
the finding applies to that call. See [user intent evidence](./user-intent-evidence.md) for which
message can count.

## Replies to a declared recipient

Containment uses an exact match on the declared tool, input field and recipient to suppress its
remote-write finding for an MCP call. The reply shortcut uses the same match and also requires the
full input to pass the secret scan. With a secret match or input too large to scan, the call gets
neither the reply shortcut nor its rule exemption.

When the user has configured deny rules, an otherwise qualifying reply needs model classification.
Auto-mode leaves the shipped `Outbound Communication` rule out of that decision and retains the
configured denies.
