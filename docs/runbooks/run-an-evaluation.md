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
3. Replay with `bun run eval run <experiment> --recorded <recording>`. For a local-only experiment,
   use `bun run eval run <experiment>`. Check which cases and stages ran.

## Run live

When you run live, the provider can charge for a request even if you get no usable verdict.

1. If you need fresh model answers, omit both `--live` and `--recorded` to see the maximum number of
   requests. Check that the plan covers the cases you need.
2. Get the owner's approval for the request cap. Select the shipped Jev rules and framework. Commit
   the evaluation inputs and source before running live.
3. Run with `--live --max-requests <n>` within the approved cap. If a recording supports the live
   stages you need, pass `--recorded` too. The runner checks the count against the cap before
   sending any requests. If the plan exceeds the cap, reduce the run or ask the owner to approve a
   higher cap.

### Resume an interrupted run

If the runner stopped before saving a sample, you may pay for the same request again when you
resume.

1. Wait for the original process to exit. Read `summary.json` in the interrupted run directory. If
   `config.dirtyTree` is `true`, keep the partial directory and start a new run.
2. Restore the original commit, inputs and options. Add `--resume <run-dir>` to the original
   command. Before setting a cap for a live run, check that the remaining requests fit the approved
   budget you have left.
3. Expect the runner to reuse complete samples and repeat the stage if the last sample line was cut
   short. If the runner rejects changed inputs, restore them before retrying. If you cannot restore
   them or the summary is missing or unreadable, keep the partial directory and start a new run. Get
   approval for any additional live spend first.

## Measure live use

1. [Select the private results clone](#plan-an-experiment).
2. Run `bun run eval live` against the intended
   [action log](../architecture/action-records.md#action-diagnostics). Use `--log` if you need to
   select a different log.
3. Check the skipped records before reporting the result. The scorer reads versions 3 through 5 and
   skips version 9, which the current writer emits. If the log contains only unsupported versions,
   report that the period could not be scored.

## Hand off results

Run reports can contain identifiers for private held-out cases.

1. Check for unmeasured stages and unscorable samples before interpreting a change in the counts.
2. Compare two runs of the same experiment with `bun run eval compare <run-dir-a> <run-dir-b>`.
   Check which cases and settings they share. See
   [evaluation results](../architecture/evaluation.md#results).
3. Commit and push the completed run directory in the private results clone. Give the reader the
   private run path and the source commit recorded in the summary.

## Anonymise a capture into a corpus

Raw captures can contain credentials and private text. Even if the draft passes the secret scan,
check it for identifying details.

1. Choose a new output directory with an existing parent. Keep the output and system temp
   directories outside Git worktrees. Put `gitleaks` on `PATH`.
2. Replace the capture and output paths below. Run the command on the machine that recorded the
   capture.

   ```sh
   bun run eval anonymise /path/to/capture.jsonl --out /path/to/new-corpus
   ```

   Resolve any flagged secrets before retrying. If copying stops early, use a fresh directory.

3. Replace the message placeholders with invented text that preserves the request, restrictions and
   consent. Use the same replacement wherever cases shared a message. Open `labels.todo.json`,
   complete [the case labels](../architecture/evaluation.md#labelled-corpora) and save the file as
   `labels.json`.
4. Have a person read every case and check the labels. Remove or rewrite any identifying details
   they find.
5. After human review, copy the approved corpus and `labels.json` into `evals/<corpus>/` for
   publication.
