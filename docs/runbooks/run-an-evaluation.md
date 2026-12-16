# Run an evaluation

When you test a change, score an action log, or prepare a corpus from captures, keep run reports in
the private results repository. Keep raw captures on the machine that recorded them. Get the owner's
approval before spending money on model requests.

## Plan an experiment

1. Point `--results` or `AUTO_MODE_EVALS_DIR` at the root of the private `zgeoff/auto-mode-evals`
   clone outside this checkout.
2. List experiments and recording names with `bun run eval list`. Choose a replay that still runs
   the code you changed. If you changed a model stage's input or model, run that stage live. See
   [what a replay can measure](../architecture/evaluation.md#recorded-answers).
3. For a replay or local-only experiment, omit `--live`. Check which cases and stages the run
   measured. If the runner reports a missing recording or held-out set, check the reported
   location. Run `bun run eval` for command usage.

## Run live

When you run live, the provider can charge for a request even if you get no usable verdict.

1. If you need fresh model answers, omit both `--live` and `--recorded` to see the maximum number
   of requests. Check that the plan covers the cases you need.
2. Get the owner's approval for the request cap. Commit the evaluation inputs and source before
   running live.
3. Run with `--live --max-requests <n>` within the approved cap. If a recording supports the live
   stages you need, pass `--recorded` too. The runner checks the count against the cap before
   sending any requests. If the plan exceeds the cap, reduce the run or ask the owner to approve a
   higher cap.

### Resume an interrupted run

If the runner stopped before saving a sample, you may pay for the same request again when you
resume.

1. Wait for the original process to exit. Check for a readable `summary.json` in the interrupted run
   directory.
2. Restore the original commit, inputs and options. Add `--resume <run-dir>` to the original
   command. Before setting a cap for a live run, check that the remaining requests fit the
   approved budget you have left.
3. Expect the runner to reuse complete samples and repeat the stage if the last sample line was cut
   short. If the runner rejects changed inputs, restore them before retrying. If you cannot restore
   them or the summary is missing or unreadable, keep the partial directory and start a new run. Get
   approval for any additional live spend first.

## Measure live use

1. Run `bun run eval live` against the intended
   [action log](../architecture/action-records.md#action-diagnostics). Use `--log` if you need to
   select a different log.
2. Check the skipped records before reporting the result. The scorer reads versions 3 through 5 and
   skips version 9, which the current writer emits. If the log contains only unsupported versions,
   report that the period could not be scored.

## Hand off results

Run reports can contain identifiers for private held-out cases.

1. Check for unmeasured stages and unscorable samples before interpreting a change in the counts.
   When comparing runs, check which cases they share and which settings differ. See
   [Evaluation results](../architecture/evaluation.md#results).
2. Commit and push the completed run directory in the private results clone. Give the reader the
   private run path and the source commit recorded in the summary.

## Anonymise a capture into a corpus

Raw captures can contain credentials and private text. Even if the draft passes the secret scan,
check it for identifying details.

1. Choose a new `--out` directory. Keep both that directory and the system temp directory outside
   Git worktrees. On the machine that recorded the capture, run `bun run eval anonymise` with
   `gitleaks` on `PATH`. If the scan fails, check that `gitleaks` can run. Resolve any potential
   secrets it flags before retrying. If copying stopped part way, rerun into a fresh directory.
2. Replace the message placeholders with invented text that preserves the request, restrictions and
   consent. Reuse the same invented text where cases shared a message. Start with `labels.todo.json`
   and complete [the case labels](../architecture/evaluation.md#labelled-corpora).
3. Have a person read every case and check the labels. Remove or rewrite any identifying details they
   find.
4. After human review, copy the approved corpus and `labels.json` into `evals/<corpus>/` for
   publication.
