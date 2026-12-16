# Session state

Auto-mode keeps two stores on disk so that short-lived CLI processes can pick up where earlier calls left off. Agents in one Claude Code session share the recorder’s entries for worktrees, branches and pull requests. The main agent and subagents with distinct agent IDs have separate denial counts. Writers lock the store they change and read it again under that lock so that parallel calls can build on one another’s updates.

```mermaid
flowchart LR
    Record["Scope recorder for either agent"] -->|merges verified additions| Scope[(Shared session scope)]
    Main[Main agent's classifier] -->|can read| Scope
    Child[Subagent's classifier] -->|can read| Scope
    Main -->|reads and can update| MainBudget[(Main agent's denial state)]
    Child -->|reads and can update| ChildBudget[(Subagent's denial state)]
```

A denial budget limits how many actions auto-mode can deny before it leaves a denied action to the user.

See [Task scope](./task-scope.md) for how the classifier uses recorded scope alongside its other sources and [Decision order](./decision-order.md) for when it reuses a denial.

## Shared session scope

For tracked Bash calls with session context, the mod sends commands matching its scope pattern to `auto-mode record` after the call returns without a denial. The recorder skips invalid requests and calls whose claimed start is outside the accepted time window. It checks candidates against Git or the forge, so a command or a printed pull request address alone cannot expand scope. Keep verification outside the lock so checking Git or the forge cannot hold up another agent’s write. When the effective `scopeSources` has no source of kind `session`, the recorder skips the update and the classifier skips the stored scope.

The recorder merges verified additions into the current scope for the session ID. Identify branches by their name and the Git metadata directory that worktrees of the same repository share. Identify pull requests by repository and number. This keeps equal names or numbers in different repositories separate. Repeated worktree paths collapse to one entry. When recordings name the same pull request, the last merge supplies its head branch.

## Denial counts

The classifier reads and writes denial state by session ID and agent ID. The classifier uses the main agent’s state when `agentID` is `null`. The `perSession` limit applies to that agent’s count, even when several agents share the same session scope.

The budget plan increments both counts for a deny within budget, including a reused deny. For an allow, the plan clears the consecutive count and last denial while keeping the session count. When a deny would exceed either limit, the plan resets both counts and clears the last denial as the classifier leaves the prompt with Claude Code. When classification itself returns no verdict, the classifier skips the update and takes no write lock.

## Concurrent updates

The CLI resolves each store under `XDG_STATE_HOME`, or under the user’s home state directory when the variable is empty or unset. A resumed session can reuse its state when its IDs and state directory stay the same.

Keep the update’s read, merge or count change, and replacement inside the same lock. Publish the completed JSON by atomic rename so readers can see a whole snapshot without locking. When updating denial state, apply the budget to the verdict reached outside the lock and the counts read inside it. Use the same counts to decide whether the deny fits the budget and how many denials are left.

A writer publishes the lock with its owner ID already in place so that a process inspecting it can identify the owner. A contender checks its wait deadline between attempts and treats a lock as stale based on its age. To replace a stale lock, the contender must claim the takeover and confirm that the lock it inspected is still there. If a contender dies during takeover, another can recover after its claim grows stale. A writer checks the owner ID before removing the lock. Keep the locked work short because a stalled writer can resume and publish after another writer takes over.

Both readers treat missing, unreadable or invalid state as empty. If a scope write fails, the CLI reports that session scope is unavailable and the tool result still reaches the agent. If a denial update fails, the classifier reports that denial counts are unavailable and uses the budget result from its unlocked snapshot.
