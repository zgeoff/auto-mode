# Action diagnostics

If Claude Code keeps its permission prompt, read the hook message in Claude Code's debug log. If you
see `no usable verdict; inspect action diagnostics`, open the action log. If auto-mode denies a tool
call, check the result in the action log for the verdict and any classifier or judge failures.

## Find out why Claude Code kept the prompt

1. Find the hook message in Claude Code's debug log. If the mod logged `evaluation skipped`, it kept
   the prompt without invoking the CLI.
2. If you set `AUTO_MODE_DIAGNOSTICS_PATH`, open that file. Otherwise, open the
   [action log in local state](../architecture/action-records.md#action-diagnostics).
3. Match `actionHash` to the first 16 hex digits of the tool-use ID's SHA-256 hash. Match the start
   and result records by `invocationID`.
4. Read `verdict` and `decidingStage` in the result. If you see `verdict: "defer"` and
   `decidingStage: "budget"`, the denial would have exceeded the
   [denial budget](./configuration.md#denial-budget). If you have only a start record, look for a
   timeout or subprocess failure in the hook log.
5. If you find no record, check whether the CLI ran with logging enabled. Run the same request with
   [`auto-mode run`](./policy.md#test-the-policy) and check stderr. If you see
   `auto-mode: diagnostics unavailable`, check that the log path is writable.

## Diagnose classifier and review failures

1. If you see a classifier failure in the result, check `diagnostics.keyResolved`. If the value is
   `false`, check whether Claude Code inherits the
   [configured key variable or can run the key command](./configuration.md#choose-a-classifier-and-a-judge).
2. If the CLI found the key, check `diagnostics.failureReason`. For `request-too-large`, try a
   smaller call. For `http-status` or `invalid-response`, check the configured endpoint and model.
   For a timeout, check the [limits on the CLI and model calls](../architecture/deadlines.md).
3. If auto-mode sent a denial for review, read `judge` for a Jev denial or `grant` for a write
   outside the task scope. If you see `judge.status: "failed"` and
   `judge.failureReason: "credential"`, the denial still applies. Check the judge's configured
   credentials before retrying. See the [decision order](../architecture/decision-order.md) for when
   a review can clear a denial.

## Choose what to log

To disable the action log for future checks, set `AUTO_MODE_DIAGNOSTICS_PATH` to an empty value.
Request captures can contain credentials and private text. Before you turn captures on, read how
auto-mode [protects action records and captures](../architecture/action-records.md).

1. To use a separate log when you reproduce a problem, set `AUTO_MODE_DIAGNOSTICS_PATH` to a
   writable file path in the environment that starts Claude Code.
2. To log the judge's reported model usage, set `AUTO_MODE_DEBUG_PATH` to a separate writable file
   path in that environment. Check `answeringModel` for the model that replied, because the usage
   can include background calls. If the usage log is empty, check CLI stderr for
   `auto-mode: judge debug line unavailable`.
3. Enable [request captures](./configuration.md#capture) only if you need the full tool input and
   task text. Keep the files private.
