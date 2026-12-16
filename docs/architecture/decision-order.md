# Decision order

The mod can run auto-mode only when Claude Code would ask for permission. Configured deny rules can disable local shortcuts. Auto-mode keeps a scope denial even if a write qualifies for a shortcut. The judge can clear a denial only on grounds that auto-mode accepts for that denial. When a retry matches, auto-mode reuses the last denial and still applies the denial budget.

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

Auto-mode can allow a call without a model by taking a local shortcut. The containment check detects writes to concrete targets outside the task scope. Jev scores how likely each rule is to block a call. The judge is the second model and reviews denials. Auto-mode uses the denial budget to limit how many denials it returns before leaving the prompt to Claude Code.

See how auto-mode establishes [task scope](task-scope.md), which [user intent evidence](user-intent-evidence.md) reaches the models, how [deadlines](deadlines.md) limit review, and how [session state](session-state.md) stores denial counts.

## Configured denies and local shortcuts

Check Claude settings before taking a fresh shortcut. Disable the read-only, regenerable-output and edit shortcuts when the user configures a `hard_deny` or `soft_deny` rule, because local checks cannot interpret the user's prose. Use empty lists when settings are missing. If auto-mode cannot read or validate the selected settings, it denies or returns no verdict according to `decision.onFailure`. If a call still needs model classification under `--local-only`, auto-mode returns no verdict.

Let a recognized read through before containment when configured denies are absent. Run containment and require loaded scope before taking a regenerable-output or edit shortcut, so a locally recognizable write cannot bypass a concrete scope finding. Use `allow` entries in Jev's soft-rule decisions. Keep containment denials in force regardless of those entries.

A qualifying reply still needs model classification when configured denies exist. Preserve the exception for that reply by omitting only the shipped `Outbound Communication` question. Keep questions for configured denies and replacement policy.

## Denials Jev sends to the judge

Jev blocks when a rule's block probability reaches `decision.blockThreshold`, even if its answer is `allow`. Auto-mode names the rule with the highest block probability in the initial denial. Send a blocking hard rule for review ahead of any soft rule, even one with a higher score, so consent cannot bypass the hard denial. Send one Jev rule for review. Instruct the judge in its policy to consider other applicable rules. If Jev cannot supply a valid answer for every question, auto-mode follows `onFailure` and has no Jev rule for the judge to review.

The judge needs a current direct message to clear a denial on consent. For a soft rule, the judge can find consent when the user asks for the operation on the target in that message. With `decision.judgeOverturns` set to `any`, the judge can also clear a denial as a misread when the evidence shows that Jev applied the rule in error. The judge cannot clear a configured hard deny. For a hard rule from the policy, auto-mode permits a misread under `any` only if that rule is the sole blocking hard rule, no configured entry blocks, and every blocking answer is `allow` with a block probability at or below the separate misread bound. Check all blocking answers before giving the judge this option, because the judge receives only one Jev denial.

## Containment denials the judge can review

Send a containment denial for review only when model review is enabled, the user names all targets in the current direct message in a form the checker accepts, and each finding permits consent. Keep denials for protected branches out of review even if the user names the branch. The judge must find consent for the actual write, so naming a worktree as a source does not authorize editing it. Require consent to clear a containment denial even when the user lets the judge clear Jev denials as misreads.

Hold an eligible containment denial while the rest of classification runs. If Jev also supplies a denial for review, send both to the judge together and require reviews in the order sent with matching rule names. Keep the reviewed rule's denial if the judge gives no usable reply. If the judge confirms the denial, use the reason from the reply. Keep the other verdict in force if the judge clears the containment denial. Otherwise, give the containment denial precedence.

## Retries and the denial budget

`auto-mode run` uses the most recent stored denial for the same session and agent. The library caller must enable the budget to get this behavior. To match a retry, compare the working directory, tool and input, as well as the text and freshness of the direct message. Object key order and Bash's `description`, `timeout` and `run_in_background` do not change the match. Resolve the direct message before comparing, so newly supplied consent or a change in freshness can trigger a fresh decision. Later scope and rule checks cannot invalidate a retry match.

Reuse the stored rule and reason before loading Claude settings or running containment and either model. Count the reused denial against the current budget so the user can still get a prompt after repeated calls. When saving the budget state, clear the last denial on an allow, replace it on a counted denial and preserve it when auto-mode defers. Clear the stored denial and counts together when you save the reset after suppressing a denial.
