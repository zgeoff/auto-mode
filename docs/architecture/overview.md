# auto-mode

The mod judges tool calls only when Claude Code would ask for permission. It can send the pending
call to a short-lived CLI. The CLI can decide locally, classify the call with Jev, and ask a
separate judge server to review a denial. The CLI decides which verdict to return, including after a
judge review. Claude Code enforces a usable verdict and keeps its prompt when the mod gets none.

```mermaid
flowchart LR
    A[Claude Code would ask] --> B[Mod]
    B -->|Eligible action request| C[CLI]
    C -->|Needs model classification| D[Jev]
    D -->|Typed answers| C
    C -->|Denials eligible for review| E[Judge server]
    E -->|Review reply| C
    C -->|Allow, deny, or empty stdout| B
    B -->|Verdict or original prompt| F[Claude Code]
```

Jev is the model that answers typed policy questions. The judge is a second model that reviews named
denials and gives a reason for each. When an agent exhausts its denial budget, the CLI defers the
next denied action to Claude Code.

## The permission prompt

Keep existing Claude Code allows and denies final when you change the classifier. The mod sends the
session's working directory and the tool input with the session, agent and task context. Preserve
the distinction between the task and what the user directly asked for in the
[user intent evidence](./user-intent-evidence.md).

`auto-mode run` exits with status 0 once it has parsed its arguments. If the CLI has no verdict, it
leaves stdout empty, or writes a notice when the rules file has a mistyped heading. The mod replaces
`ask` only when the subprocess succeeds and returns a usable verdict. The mod requires a reason with
a deny so the agent can respond. See [deadlines](./deadlines.md) for which failures keep the prompt
and which preserve or produce a deny.

## The decision

The CLI loads auto-mode config and reads Claude Code's `autoMode` settings and policy as needed. It
uses facts about the action and the host to decide locally when it can and to build the evidence it
sends when it needs a model. Read [target evidence](./target-evidence.md) before changing how the
CLI identifies what an action would touch. Read [task scope](./task-scope.md) before changing how
the CLI decides which writes and replies belong to the task.

The CLI uses the policy to interpret Jev's answers and checks whether the judge's reply can clear a
denial. It applies the denial budget before writing a verdict, so a deny inside the classifier can
still leave Claude Code's prompt in place. Read the [decision order](./decision-order.md) before
moving a shortcut, changing which denials can go to review, or reusing a verdict.

## The processes

```mermaid
flowchart LR
    subgraph Host[Local machine]
        A[Claude Code with mod] -->|stdin and stdout| B[CLI]
        A -->|Finished Bash call on stdin| R[Scope recording CLI]
        R -->|Verify a pull request| G[GitHub CLI]
        B -->|Run configured key command| K[Credential helper]
        B -->|Unix socket| C[Judge server]
        C -->|Claude Agent SDK| D[Judge Claude Code process]
    end
    B -->|Decision request| E[Jev API]
    D -->|Local login or configured API key| F[Judge model provider]
    G --> H[GitHub]
```

The CLI starts `auto-mode judge-server` on demand so a review process can outlive the tool call that
started it. The CLI uses the session and the CLI file's path and modification time to name its
private Unix socket. The CLI sends the review prompt. If the judge uses an API key, the CLI also
sends the endpoint and key it resolved. The server rejects malformed requests and queues reviews.
Keep reviews independent when they share a process. The server clears the judge's conversation
before reusing the process and disables tools and session persistence for the judge. The server
shuts down after it has been idle.

The published package includes the core library, CLI, policy and Claude Code mod. If you call the
library directly, you can run the same classifier in your own process. If you request a Claude Agent
SDK review without supplying a session, the library starts and stops the judge process.

## The stores

The CLI reads [auto-mode configuration and policy](../guides/configuration.md) and
[Claude Code's rule settings](../guides/configuration.md#import-claude-rules). The CLI gathers
[MCP server facts](./target-evidence.md#checkout-facts) from Claude Code's configuration. The mod
keeps [prompts and assignments](./user-intent-evidence.md#prompt-origins-and-agent-identity) in
memory.

The launcher can [declare scope](./task-scope.md#scope-sources). On disk, the CLI keeps records of
verified worktrees, branches and pull requests in one store. It keeps denial counts and each agent's
last denial in a separate store. Before changing either store, read
[session state](./session-state.md) for how to handle updates from parallel calls.

The CLI can write action diagnostics. If you enable captures, the CLI can keep requests and
verdicts. If a record write fails, the CLI reports the failure as a diagnostic and preserves the
verdict. See [action records](./action-records.md) for what the CLI writes and how it protects the
contents. Read [evaluation](./evaluation.md) to see how the separate evaluation code uses labelled
cases and model answers to measure changes to the classifier.
