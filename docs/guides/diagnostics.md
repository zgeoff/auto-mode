# Action diagnostics

When auto-mode denies a tool call or Claude Code keeps its permission prompt, start with the action log. Check the result for the verdict and any classifier or judge failures. If the mod reports `no usable verdict; inspect action diagnostics`, use the hook message to find the CLI records for that check.

## Find out why Claude Code kept the prompt

1. Find the hook message in Claude Code's debug log. If the mod logged `evaluation skipped`, it kept the prompt without invoking the CLI.
2. Open the [action log in local state](../architecture/action-records.md#action-diagnostics). If you set `AUTO_MODE_DIAGNOSTICS_PATH`, open that file.
3. Read `verdict` and `decidingStage` in the result. If you see `verdict: "defer"` and `decidingStage: "budget"`, the denial would have exceeded the [denial budget](./configuration.md#denial-budget). If you have only a start record, look for a timeout or subprocess failure in the hook log.
4. If you have no record, check whether the CLI ran with logging enabled. If the CLI printed `auto-mode: diagnostics unavailable`, check that the CLI can write to the log path. If several checks overlap, use a separate log for the next check.

## Diagnose classifier and review failures

1. If the result reports a classifier failure, check `diagnostics.keyResolved`. If the value is `false`, check whether Claude Code inherits the [configured key variable or can run the key command](./configuration.md#choose-a-classifier-and-a-judge).
2. If the key resolved, check `diagnostics.failureReason`. For `request-too-large`, try a smaller tool call. For a large edit, try one file at a time. For `http-status` or `invalid-response`, check the configured endpoint and model. For a timeout, check the [limits on the CLI and model calls](../architecture/deadlines.md).
3. If a denial went to review, read `judge` for a Jev denial or `grant` for a write outside the task scope. If you see `judge.status: "failed"` and `judge.failureReason: "credential"`, the denial still applies. Check the judge's configured credentials before retrying. See the [decision order](../architecture/decision-order.md) for when a review can clear a denial.

## Choose what to log

An empty `AUTO_MODE_DIAGNOSTICS_PATH` disables the action log for future checks. Request captures can contain credentials and private text. Before you turn captures on, read how auto-mode [protects action records and captures](../architecture/action-records.md).

1. To use a separate log when you reproduce a problem, set `AUTO_MODE_DIAGNOSTICS_PATH` to a writable file path in the environment that starts Claude Code.
2. If you need the judge's reported model usage, set `AUTO_MODE_DEBUG_PATH` to a separate writable file path in that environment. Use `answeringModel` to identify the model that replied, because the usage can include background calls. If you see no log entry, check whether a review returned usage and whether the CLI reported `auto-mode: judge debug line unavailable`.
3. Enable [request captures](./configuration.md#capture) only if you need the full tool input and task text. Keep the files private.
