# auto-mode documentation

Use the mod to run the auto-mode CLI when Claude Code would ask for permission. For installation
and everyday use, read the [root README](../README.md). Try the mod in a test session before you rely on it.

## Architecture

- Follow a prompted call from Claude Code to a verdict in the [overview](./architecture/overview.md), including the processes and stores it uses.
- Read the [decision order](./architecture/decision-order.md) to see when configured denies stop shortcuts, the judge can clear a denial and a retry can reuse one.
- See how the hook limits credential lookup, classification and review, and what happens when each fails, in [evaluation deadlines](./architecture/deadlines.md).
- Trace what the models receive from the original task, delegated work and latest direct user message in [user intent evidence](./architecture/user-intent-evidence.md).
- Read [target evidence](./architecture/target-evidence.md) to see how auto-mode finds targets for shell commands, file edits and forge calls, and where it uses checkout facts.
- Check how auto-mode uses declared scope and verified session activity to judge writes and replies in [task scope](./architecture/task-scope.md).
- See how auto-mode shares scope across parallel calls, counts denials per agent and preserves concurrent updates in [session state](./architecture/session-state.md).
- Check what auto-mode saves in diagnostics and opt-in captures and how it protects each record in [action records](./architecture/action-records.md).
- Read [evaluation](./architecture/evaluation.md) to see how auto-mode uses labelled corpora, what live runs measure and what replays can show.

## Guides

- [Configure auto-mode](./guides/configuration.md) to choose models for classification and review, set the task's write scope, tune denials, import Claude rules or capture requests.
- Write or recover a launcher's scope file in [Declaring a session's scope](./guides/scope-file.md).
- Try the mod in a test session or check a mod change in [Claude permission mod](./guides/claude-mod.md).
- Choose which calls bypass auto-mode and write exclusions in [Suggested allowlists](./guides/allowlists.md).
- Replace and test a policy in [Writing a policy](./guides/policy.md).
- Use [action diagnostics](./guides/diagnostics.md) to find out why Claude Code kept a prompt, diagnose model failures or choose what to log.

## Runbooks

- Plan and run an experiment, hand off results or anonymise a capture in [Run an evaluation](./runbooks/run-an-evaluation.md).
- Set a version, merge the release pull request or recover from a release failure in [Releasing](./runbooks/releasing.md).

## Decisions

Each record holds one choice, its reasons and the options it beat.

- [Deny with a reason in place of ask](./decisions/0001-deny-with-a-reason-in-place-of-ask.md)
- [Block rules cover only catastrophic harm](./decisions/0002-block-rules-cover-only-catastrophic-harm.md)
- [Allow by default below a block threshold](./decisions/0003-allow-by-default-below-a-block-threshold.md)
- [A judge reviews Jev's denies](./decisions/0004-a-judge-reviews-jevs-denies.md)
- [Containment is a deterministic veto](./decisions/0005-containment-is-a-deterministic-veto.md)
- [The task scope is a union of sources](./decisions/0006-the-task-scope-is-a-union-of-sources.md)
- [Consent is specific and current](./decisions/0007-consent-is-specific-and-current.md)
- [Bundle the Betterleaks rules](./decisions/0008-bundle-the-betterleaks-rules.md)
- [A core library and one Claude Code mod](./decisions/0009-a-core-library-and-one-claude-code-mod.md)
- [Results live in a private repo](./decisions/0010-results-live-in-a-private-repo.md)

## The policy itself

- [`policy/rules.md`](../policy/rules.md): what is blocked.
- [`policy/decision.md`](../policy/decision.md): the framework Jev reads.
- [`policy/judge.md`](../policy/judge.md): the framework the judge reads.
