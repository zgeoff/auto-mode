# Evaluation deadlines

When the hook runs the CLI for a pending prompt, it passes one deadline for credential commands and model requests. Time spent early in the run leaves less for later work. The deadline comes before the hook's subprocess timeout, which gives the CLI time to return a verdict when the model runs out of time. If the hook receives no usable verdict, Claude Code keeps its prompt.

```mermaid
flowchart TD
    Hook[Claude Code hook] -->|Subprocess timeout| CLI[CLI]
    Hook -->|Shared deadline| CLI
    CLI -->|Time left, capped per operation| Key[Credential command]
    CLI -->|Time left, capped per operation| Jev[Jev request]
    CLI -->|Time left, capped per operation| Judge[Judge review]
```

Jev is the model that classifies the action. The judge reviews denials that qualify for review. See [Decision order](./decision-order.md) for which denials qualify and when the denial budget returns a decision to the user.

## Hook timeout and shared deadline

The hook checks Claude Code's remaining time to decide whether to start the CLI. It sets the subprocess timeout from its own limits and passes an absolute time in Unix milliseconds as `--evaluation-deadline`, which `auto-mode run` accepts only with `--jev-only`. Keep the deadline earlier than the subprocess timeout so the CLI has time to finish handling a failure and write its verdict.

The CLI bases each credential command, Jev request or judge review timer on the shorter of the remaining time and the operation's limit. In `--jev-only` mode the CLI caps both model timeouts and signals cancellation to those operations on `SIGTERM` or `SIGINT` during evaluation. Local decisions and retry verdicts can still complete after the shared deadline. The subprocess timeout covers the whole run, including preparation and work after the model replies. The hook keeps the prompt if the subprocess times out, fails, or returns unusable output, or if Claude Code cancels the check before the hook accepts the verdict.

## Credentials and classification

If the configured environment variable supplies a key, the CLI can read it without starting a credential command. The CLI checks for expiry or cancellation before starting a command and discards any output from a stopped command. When the CLI stops a command on Unix, it signals the process group and closes stdout once the child exits, so a descendant outside the group cannot delay the decision.

Check the deadline again after credential lookup and evidence gathering so slow preparation cannot give the Jev request a fresh budget. If Jev lacks a key, runs out of time or fails to return a usable answer, `decision.onFailure` governs what classification contributes. Under `defer`, Jev supplies no verdict. Under `deny`, it supplies a `Classifier Unavailable` denial subject to the denial budget. The CLI applies the same policy when loading Claude Code rules fails. If the CLI cannot load auto-mode's own configuration or rejects the supplied deadline, it stops before classification and leaves stdout empty.

## Judge review

The judge uses the same deadline for its own credential command when it needs an API key. A judge configured to use the Claude Code login skips that lookup. The CLI starts the review timer after credentials and policy preparation, so connecting to or starting the judge server spends time from the review budget. The server uses its own per-review timer from the request, based on the capped review limit. That timer includes time in the queue. If the CLI's timer expires while awaiting a reply, the CLI closes the connection and the server cancels the unanswered review. Cancelling a queued review leaves the earlier review running. Cancelling an active review stops its judge process.

If the judge cannot get a required key, times out or fails to supply a usable decision, the review still returns a denial. A Jev denial uses the standard reason for the rule under review, and a denial for a write outside the task scope keeps its original reason. The judge needs a usable reply to clear either denial, regardless of `decision.onFailure`.
