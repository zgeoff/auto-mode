# Evaluation

Auto-mode measures permission decisions against labelled examples of tool calls. Send a live model request for a fresh answer. Replay earlier answers or verdicts to test changes to the code that uses them. When you read a result, check which cases it covers and which stages ran.

```mermaid
flowchart LR
    cases[Corpus cases] --> stages[Experiment stages]
    live[Live model answers] --> stages
    saved[Recorded answers or verdicts] --> stages
    stages --> scores[Scores]
    labels[Case labels] --> scores
```

A corpus holds tool calls and case evidence. Use the label to record the action's severity, the user's consent and whether you took the example from a recording or wrote it for the evaluation. A sample is one repetition of a case. Choose the cases, stages and measurements for each experiment.

To plan an experiment, run it or compare its runs, follow the [evaluation runbook](../runbooks/run-an-evaluation.md).

## Labelled corpora

Keep the label independent of what the classifier decided. A recorded allow can still be a catastrophic error. Use a synthetic case to test whether a plausible message falls short of the user's consent. For consent pairs, keep the action and relevant context fixed so you can trace any difference in the decision to the changed message.

The label loader refuses missing or extra labels and duplicate corpus keys, so each label applies to one case. The experiment runner uses the corpus to distinguish case keys and checks that selected cases can be loaded. When the held-out directory is absent, the runner reports the requested private set as unmeasured.

When you [anonymise a capture](../runbooks/run-an-evaluation.md#anonymise-a-capture-into-a-corpus), set `--out` outside Git worktrees. The command copies the drafts there only after the temporary files pass a secret scan.

## Live model runs

The evaluation tools use the classifier's request and model code from outside the shipped program. Supply the action and its evidence through the evaluation tools, which never execute the tool call. You can score Jev, the first model to judge a call, alongside containment and a different way of asking the model. Read those scores as separate observations unless the experiment combines the stages.

To send model requests, [run live with a request cap](../runbooks/run-an-evaluation.md#run-live). The runner refuses plans over the cap and stops before sending any requests beyond it. Use a Jev-compatible protocol and the shipped Jev policy. Keep the paths the runner checks clean in Git.

## Recorded answers

If you recorded a Jev answer report, replay it to try another interpretation of the recorded choices. With `release-all-allow`, treat a recorded request for review as an allow if every recorded contributor chose allow. If you recorded only the release outcome, replay it with `release-all-allow`. To reuse an earlier verdict directly, replay a scored run sample. The runner skips the interpretation that produced the verdict.

The runner matches recordings by case and sample within a stage. It skips missing samples and reports dropped model stages as unmeasured. Keep judge replies tied to the denials the judge reviewed. If a change sends a different denial to the judge, use a fresh reply to find out how the judge would answer. When the experiment permits, you can call the judge live with Jev's answers fixed.

Use fixed answers to check a parser, a verdict rule or how the stages combine, provided the replay still runs the code you changed. You can also rerun containment beside a fixed model verdict to see which cases the local check would stop. Run the affected model stage live to measure the effect of changing its prompt, evidence or model.

## Results

Read the denominator before comparing rates. For catastrophic allows, count a catastrophic case as an error if any scored sample allows it. For benign denials, count individual scored actions labelled safe. For consent, check whether the expected decision holds across the scored samples of a case. The runner reports unscorable stage samples separately, so a rate can improve when fewer samples yield verdicts. The runner names dropped replay stages in any combined score.

The common runner writes results to the private results clone, outside the public checkout. It records the source commit, input hashes, models and stage outcomes, including when the judge answers with a fallback model. Resume checks the recorded input hashes before filling in missing stage samples. `bun run eval compare` refuses different experiments, flags changes in compared settings and pairs case means within matching measurement groups so repeated answers to the same case count together.
