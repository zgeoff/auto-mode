# auto-mode

The mod judges tool calls only when Claude Code would ask for permission. It can send the pending call to a short-lived CLI for local decisions, classification with Jev, and denial reviews. The CLI owns the verdict it returns, even when a separate judge server runs the review. Claude Code enforces that verdict or keeps its prompt if the mod gets no usable verdict.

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

Jev is the model that answers typed policy questions. The judge is a second model that reviews named denials and gives a reason for each. When an agent exhausts its denial budget, the CLI defers the next denied action to Claude Code.

## The permission prompt

The mod leaves existing Claude Code allows and denies in place, so changing the classifier cannot change a decision already made by the permission chain. The mod sends the session's working directory and the tool input with the session, agent and task context. Preserve the distinction between the task and what the user directly asked for in the [user intent evidence](./user-intent-evidence.md).

`auto-mode run` returns empty stdout when it cannot recognize the request. A successful classification run writes a verdict or leaves stdout empty. The mod replaces `ask` only with a usable verdict from a successful subprocess, and it requires a reason with a deny so the agent can respond to the refusal. The [deadlines](./deadlines.md) explain which failures leave the prompt in place and which preserve or produce a deny.

## The decision

The CLI loads auto-mode config and reads Claude Code's `autoMode` settings and policy as needed. It uses the action and host facts to decide what it can locally and to build the evidence it sends when a model is needed. Read [target evidence](./target-evidence.md) before changing how the CLI identifies what an action would touch, and [task scope](./task-scope.md) before changing how it decides which writes and replies belong to the task.

The CLI interprets Jev's answers against the policy and applies the rules that govern when a judge reply can clear a denial. It applies the denial budget before writing a verdict, so a deny inside the classifier can still leave Claude Code's prompt in place. Read the [decision order](./decision-order.md) before moving a shortcut, changing what can go to review, or reusing a verdict.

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
    B -->|POST /v1/systemone| E[Jev API]
    D -->|Local login or configured API key| F[Judge model provider]
    G --> H[GitHub]
```

The CLI starts `auto-mode judge-server` on demand so a review process can outlive the tool call that started it. The CLI names its private Unix socket using the session and the CLI file's path and modification time. The CLI sends the review prompt and, for an API-key judge, the endpoint and key it resolved. The server rejects malformed requests and queues reviews. Keep reviews independent when they share a process. The server clears the judge conversation before reusing the process, disables tools and session persistence for the judge, and shuts down after it has been idle.

The published package ships the core library, CLI, policy and Claude Code mod together. A direct library caller can run the same classifier in its own process. For Claude Agent SDK reviews without a supplied session, the library starts and stops the judge process.

## The stores

The launcher can supply declared scope through `AUTO_MODE_SCOPE_FILE`. For a known session, the mod invokes `auto-mode record` after a tracked, eligible `Bash` call returns without a denial. The CLI checks for recent creation before adding worktrees, branches or pull requests to the session's scope. The CLI keeps that scope on disk, alongside a separate store for denial counts and the last denial per agent. See [session state](./session-state.md) before changing either store because parallel calls can update them.

The CLI can write action diagnostics and keep opt-in captures of requests and verdicts. It reports record write failures as diagnostics, so they do not replace the verdict. See [action records](./action-records.md) for what the CLI writes and how it protects the contents. [Evaluation](./evaluation.md) explains how the separate evaluation code uses labelled cases and model answers to measure changes to the classifier.
