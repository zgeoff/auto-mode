# Session state

Auto-mode keeps two stores on disk so that each short-lived CLI process can use state from earlier calls. Agents in one Claude Code session share the recorder’s entries for worktrees, branches and pull requests. The main agent and subagents with distinct agent IDs have separate denial counts. Lock the store before reading it again for an update so that concurrent calls can use one another’s updates.

```mermaid
flowchart LR
    Record["Scope recorder for either agent"] -->|merges verified additions| Scope[(Shared session scope)]
    Main[Main agent's classifier] -->|can read| Scope
    Child[Subagent's classifier] -->|can read| Scope
    Main -->|reads and can update| MainBudget[(Main agent's denial state)]
    Child -->|reads and can update| ChildBudget[(Subagent's denial state)]
```

Auto-mode uses the denial budget to limit how many actions it denies before leaving a denied action to the user.

See [Task scope](./task-scope.md) for how the classifier uses recorded scope alongside its other sources and [Decision order](./decision-order.md) for when it reuses a denial.

## Shared session scope

For tracked Bash calls with session context, the mod sends commands matching its scope pattern to `auto-mode record` after the call returns without a denial. The recorder skips invalid requests and calls that report a start time outside the accepted window. It adds to scope only after checking candidates against Git or the forge. A command or a printed pull request address alone cannot expand scope. Keep verification outside the lock so checking Git or the forge cannot hold up another agent’s write. When the effective `scopeSources` has no source of kind `session`, the recorder skips the update and the classifier skips the stored scope.

The recorder merges verified additions into the current scope for the session ID. Identify branches by their name and the Git metadata directory that worktrees of the same repository share. Identify pull requests by repository and number. These keys distinguish branches with the same name or pull requests with the same number across repositories. Keep one entry per worktree path. When recordings refer to the same pull request, keep the head branch from the last merge.

## Denial counts

The classifier reads and writes denial state by session ID and agent ID. The classifier uses the main agent’s state when `agentID` is `null`. The `perSession` limit applies to that agent’s count, even when several agents share the same session scope.

For a deny within budget, increment both counts, including when reusing a deny. For an allow, clear the consecutive count and last denial and keep the session count. When a deny would exceed either limit, reset both counts, clear the last denial and leave the prompt with Claude Code. When classification itself returns no verdict, the classifier skips the update and takes no write lock.

## Concurrent updates

The CLI resolves each store under `XDG_STATE_HOME`, or under the user’s home state directory when the variable is empty or unset. A resumed session can reuse its state when its IDs and state directory stay the same.

Keep the update’s read, merge or count change, and replacement inside the same lock. Publish the completed JSON by atomic rename so readers can see a whole snapshot without locking. When updating denial state, apply the budget to the verdict reached outside the lock and the counts read inside it. Use the same counts to decide whether the deny fits the budget and how many denials are left.

Publish the lock with the owner ID in place so that another process can identify the owner. While waiting for the lock, check the deadline between attempts and use the lock’s age to decide whether it is stale. Before replacing a stale lock, claim the right to replace it and confirm that the lock you inspected is still there. If a process dies while taking over, another can recover once the claim is stale. Check the owner ID before removing the lock. Keep the locked work short because a stalled writer can resume and publish after another writer takes over.

Both readers treat missing, unreadable or invalid state as empty. If a scope write fails, the CLI reports that session scope is unavailable and the tool result still reaches the agent. If a denial update fails, the classifier reports that denial counts are unavailable and uses the budget result from its unlocked snapshot.
