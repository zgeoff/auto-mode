# Decision order

The Claude Code mod calls auto-mode only for an `ask`. Configured denies can stop a local shortcut, and a write shortcut cannot clear a denial from the scope check. The judge can clear a denial only on grounds that auto-mode accepts for that denial. A matching retry starts with the last denial and still goes through the denial budget.

```mermaid
flowchart TD
    Ask[Mod invokes auto-mode] --> Retry{Matches last denial?}
    Retry -->|Yes| Budget[Denial budget]
    Retry -->|No| Settings[Claude settings]
    Settings -->|Usable| Read{Read-only shortcut?}
    Settings -->|Unreadable| Budget
    Read -->|Yes| Budget
    Read -->|No| Scope[Containment check]
    Scope -->|Denial ineligible for review| Budget
    Scope -->|Pass or hold denial for review| Decide[Other local shortcuts or Jev]
    Decide -->|Denial eligible for review| Judge[Judge]
    Decide -->|No denial eligible for review| Budget
    Judge --> Budget
```

A local shortcut lets auto-mode allow a call without a model. Containment detects writes to concrete targets outside the task scope. Jev scores whether rules block a call, and the judge is the second model that reviews denials. The denial budget limits how many denials auto-mode returns before it leaves a prompt to Claude Code.

See how auto-mode establishes [task scope](task-scope.md), which [user intent evidence](user-intent-evidence.md) reaches the models, how [deadlines](deadlines.md) limit review, and how [session state](session-state.md) stores denial counts.

## Configured denies and local shortcuts

Check Claude settings before taking a fresh shortcut. Disable the read-only, regenerable-output and edit shortcuts when the user configures a `hard_deny` or `soft_deny` rule, because local checks cannot interpret the user's prose. Missing settings supply empty lists. If the selected settings are unreadable or invalid, `decision.onFailure` determines whether auto-mode denies or returns no verdict. If a call still needs model classification under `--local-only`, auto-mode returns no verdict.

Let a recognized read through before containment when configured denies are absent. Keep the regenerable-output and edit shortcuts behind containment and require loaded scope, so a locally recognizable write cannot skip a concrete finding. An `allow` entry informs Jev's soft-rule decisions and cannot clear a containment denial.

A qualifying reply still needs model classification when configured denies exist. Omit only the shipped `Outbound Communication` question for that reply, so the exception survives without dropping questions for configured denies or replacement policy.

## Denials Jev sends to the judge

Jev blocks when a rule's block probability reaches `decision.blockThreshold`, even if its answer is `allow`. The initial denial names the rule with the highest block probability. Pick a blocking hard rule first for review, even below a higher-scoring soft rule, so consent cannot bypass the hard denial. Send one Jev rule for review and direct the judge through its policy to consider other applicable rules. If Jev cannot supply a valid answer for every question, auto-mode follows `onFailure` and has no Jev rule for the judge to review.

For a soft rule, the judge can find consent when the current direct message asks for the operation on the target. Consent overturns require a current direct message. With `decision.judgeOverturns` set to `any`, the judge can also clear a misread, where the evidence shows that the rule was applied in error. A configured hard deny cannot clear on review. For a hard rule from the policy, auto-mode permits a misread under `any` only if it is the sole blocking hard rule, no configured entry blocks, and every blocking answer is `allow` with a block probability at or below the separate misread bound. Check all blocking answers before giving the judge this option, because the judge receives only one Jev denial.

## Containment denials the judge can review

Containment lets the judge review a denial only when model review is enabled, the current direct message names all the targets in a form the checker accepts, and each finding permits consent. A protected branch remains ineligible even if the user names it. The judge must find consent for the actual write, so mentioning a worktree as a source does not authorize editing it. This review requires consent even when the user allows misread overturns for Jev denials.

Hold an eligible containment denial while the rest of classification runs. If Jev also supplies a denial for review, send both to the judge together and require reviews in the order sent with matching rule names. Keep the reviewed rule's denial without a usable reply, and use the judge's reason on confirmation. Clearing containment leaves the other verdict in force, and an uncleared containment denial takes precedence.

## Retries and the denial budget

`auto-mode run` uses the most recent stored denial for the same session and agent. The library caller must enable the budget to get this behavior. A retry matches on the working directory, tool, input and direct message text and freshness. Object key order and Bash's `description`, `timeout` and `run_in_background` do not change the match. Resolve the direct message before comparing, so newly supplied consent or a change in freshness can trigger a fresh decision. Later scope and rule checks cannot invalidate a retry match.

Reuse the stored rule and reason before loading Claude settings or running containment and either model. Count the reused denial against the current budget, so repeated calls can still leave the prompt to the user. Save the budget state with the last denial cleared on an allow or replaced on a counted denial, and preserve the last denial when auto-mode defers. Clear the stored denial and counts together when you save the reset after suppressing a denial.
