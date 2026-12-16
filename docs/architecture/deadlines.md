# Evaluation deadlines

When the hook runs the CLI for a pending prompt, it passes one deadline for credential commands and model requests. The CLI has less time for both when preparation takes longer. The hook sets the deadline before the subprocess times out so the CLI can handle a timeout and write a verdict if it has one. If the hook receives no usable verdict, Claude Code keeps its prompt.

```mermaid
flowchart TD
    Hook[Claude Code hook] -->|Subprocess timeout| CLI[CLI]
    Hook -->|Shared deadline| CLI
    CLI -->|Time left, capped per operation| Key[Credential command]
    CLI -->|Time left, capped per operation| Jev[Jev request]
    CLI -->|Time left, capped by the review limit| Review[CLI review request]
    Review -->|Configured limit with the hook cap| Judge[Judge server timer]
```

Jev is the model that classifies the action. See [Decision order](./decision-order.md) for which denials the judge reviews and when auto-mode leaves the prompt to Claude Code after exhausting its denial budget.

## Hook timeout and shared deadline

The hook checks Claude Code's remaining time to decide whether to start the CLI. It uses its own limits to set the subprocess timeout and passes an absolute deadline in Unix milliseconds as `--evaluation-deadline`. The command `auto-mode run` accepts that flag only with `--jev-only`. Keep the deadline earlier than the subprocess timeout so the CLI has time to finish handling a failure and write its verdict.

The CLI stops waiting for a credential command, Jev request or judge reply at the shared deadline. In `--jev-only` mode, the CLI caps both model timeouts and signals both model operations to cancel if it receives `SIGTERM` or `SIGINT` during evaluation. Local decisions and retry verdicts can still complete after the shared deadline. The subprocess timeout covers the whole run, including preparation and work after the model replies. The hook keeps the prompt if the subprocess times out, fails or returns unusable output. The hook also keeps the prompt if Claude Code cancels the check before the hook accepts the verdict.

## Credentials and classification

If the key is in the configured environment variable, the CLI can read it without starting a credential command. The CLI checks for expiry or cancellation before starting a command and discards any output from a stopped command. When the CLI stops a command on Unix, it signals the process group and closes stdout once the child exits, so a descendant outside the group cannot delay the decision.

Check the deadline again after credential lookup and evidence gathering so slow preparation cannot give the Jev request a fresh budget. If Jev lacks a key, runs out of time or fails to return a usable answer, the CLI follows `decision.onFailure`. With `defer`, the CLI returns no classification verdict. With `deny`, the CLI produces a `Classifier Unavailable` denial subject to the denial budget. The CLI applies the same policy when it cannot load Claude Code rules. If the CLI cannot load auto-mode's own configuration or rejects the supplied deadline, it stops before classification and leaves stdout empty.

## Judge review

The judge uses the same deadline for its own credential command when it needs an API key. If you configure the judge to use the Claude Code login, it skips that lookup. After preparing credentials and policy, the CLI starts its review timer before connecting, using the shorter of the time left and its review limit. The server starts its own timer when it accepts the request. It uses the configured limit, capped by the hook when applicable, and includes time spent in the queue. If the CLI is still waiting when its timer expires, it closes the connection and the server cancels the review. If you cancel a queued review, the earlier review keeps running. If you cancel an active review, the server stops its judge process.

If the judge cannot get a required key, times out or fails to supply a usable decision, the CLI keeps the denial. The CLI uses the standard reason for the Jev rule under review and keeps the original reason for a denial of a write outside the task scope. The CLI needs a usable reply from the judge to clear either denial, regardless of `decision.onFailure`.
