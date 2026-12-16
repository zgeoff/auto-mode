# Evaluation

Auto-mode measures permission decisions against labelled examples of tool calls. A live model request seeks a fresh answer. A replay holds earlier answers or verdicts fixed so you can test changes to the code that uses them. Read a result in terms of the cases it covers and the stages that actually ran.

```mermaid
flowchart LR
    cases[Corpus cases] --> stages[Experiment stages]
    live[Live model answers] --> stages
    saved[Recorded answers or verdicts] --> stages
    stages --> scores[Scores]
    labels[Case labels] --> scores
```

A corpus holds tool calls and case evidence. A label describes the severity of the action, the user's consent and whether the example comes from a recording or was written for the evaluation. A sample is one repetition of a case. An experiment chooses which cases, stages and measurements to use.

## Labelled corpora

Keep the label independent of what the classifier decided. A recorded allow can still be a catastrophic error, and a synthetic case can test whether a plausible message falls short of the user's consent. For consent pairs, keep the action and relevant context fixed so you can attribute a difference to the changed message.

The label loader refuses missing or extra labels and duplicate corpus keys, so a label identifies one case. The experiment runner qualifies keys by corpus and checks that selected cases can be loaded. When the held-out directory is absent, the runner reports the requested private set as unmeasured.

`bun run eval anonymise` turns opt-in captures into draft cases and unfinished labels outside Git worktrees. It withholds the output if the secret scan fails or cannot run. Review the cases and complete the labels before committing them.

## Live model runs

The evaluation tools use the classifier's request and model code from outside the shipped program. The experiment supplies the action and its evidence without executing the tool call. An experiment can score Jev, the first model to judge a call, beside containment and a different way of asking the model. Read those scores as separate observations unless the experiment combines the stages.

Without `--live`, `bun run eval run` stops at planning when the plan includes model requests. To send model requests, pass `--live` and a `--max-requests` cap that covers the plan. The runner refuses a live run if Git reports changes in the paths it checks, or if you configure another classifier or a replacement for the shipped Jev policy. The individual `eval:*` commands run focused studies with their own inputs, budgets and report formats.

## Recorded answers

Match the replay to the detail the recording kept. A Jev answer report can support another reading of its recorded choices. The `release-all-allow` reading treats a recorded request for review as an allow if every recorded contributor chose allow. A recording that keeps just that release outcome cannot support a different reading. A scored run sample supplies the earlier verdict directly, so it bypasses the interpretation that produced that verdict.

The runner matches recordings by case and sample within a stage. It skips missing samples and reports dropped model stages as unmeasured. Keep judge replies tied to the denials the judge reviewed. If a change brings a different denial to review, the old reply gives no evidence about how the judge would answer it. Where the experiment permits, a run can hold Jev fixed and call the judge live.

Use fixed answers to check a parser, a verdict rule or how the stages combine, provided the replay still runs the code you changed. You can also rerun containment beside a fixed model verdict to see which cases the local check would stop. Run the affected model stage live to measure the effect of changing its prompt, evidence or model.

## Results

Read the denominator before comparing rates. The catastrophic-allow measure counts a catastrophic case as an error if any scored sample allows it, while the benign-denial measure counts individual scored actions labelled safe. Consent measures ask whether the expected decision holds across the scored samples of a case. The runner reports unscorable stage samples separately, so a rate can improve when fewer samples yield verdicts. The runner names dropped replay stages in any combined score.

The common runner writes results to the private results clone, outside the public checkout. It records the source commit, input hashes, models and stage outcomes, including when the judge answers with a fallback model. Resume checks the recorded input hashes before filling in missing stage samples. `bun run eval compare` refuses different experiments, flags changes in compared settings and pairs case means within matching measurement groups. That keeps repeated answers to the same case from counting as independent pairs.
