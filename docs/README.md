# auto-mode documentation

auto-mode answers the permission prompts Claude Code would show, through a Claude Code mod that runs
the auto-mode CLI for each prompted call. For install and everyday use, read the
[root README](../README.md).

## Architecture

- Follow a prompted call from Claude Code to a verdict in the
  [overview](./architecture/overview.md), including the processes and stores it uses.
- Read the [decision order](./architecture/decision-order.md) to see when configured denies stop
  shortcuts, the judge can clear a denial and a retry can reuse one.
- See how the hook limits credential lookup, classification and review, and what happens when each
  fails, in [evaluation deadlines](./architecture/deadlines.md).
- Trace what the models receive from the original task, delegated work and latest direct user
  message in [user intent evidence](./architecture/user-intent-evidence.md).
- Read [target evidence](./architecture/target-evidence.md) to see how auto-mode finds targets for
  shell commands, file edits and forge calls, and where it uses checkout facts.
- Check how auto-mode uses declared scope and verified session activity to judge writes and replies
  in [task scope](./architecture/task-scope.md).
- See how auto-mode shares scope across parallel calls, counts denials per agent and preserves
  concurrent updates in [session state](./architecture/session-state.md).
- Check what auto-mode saves in diagnostics and opt-in captures and how it protects each record in
  [action records](./architecture/action-records.md).
- Read [evaluation](./architecture/evaluation.md) to see how auto-mode uses labelled corpora, what
  live runs measure and what replays can show.

## Guides

- [Configure auto-mode](./guides/configuration.md): choose a classifier and a judge, set the task's
  write scope, tune denials, import Claude rules, capture requests, and validate a change.
- [Declaring a session's scope](./guides/scope-file.md): the scope file format a launcher writes,
  how to write it, and how to recover a missing one.
- [Claude permission mod](./guides/claude-mod.md): try the mod in a test session, what happens when
  Claude Code asks for approval, and how to check a mod change.
- [Suggested allowlists](./guides/allowlists.md): `permissions.allow` against `autoMode.allow`,
  which entries bypass auto-mode, and how to write exclusions.
- [Writing a policy](./guides/policy.md): choose what to change, replace a policy file, and test it.
- [Action diagnostics](./guides/diagnostics.md): find out why Claude Code kept a prompt, diagnose
  classifier and review failures, and choose what to log.

## Runbooks

- [Run an evaluation](./runbooks/run-an-evaluation.md): plan an experiment, run it live, resume it,
  measure live use, hand off results, and anonymise a capture into a corpus.
- [Releasing](./runbooks/releasing.md): set a version, merge the release pull request, and recover a
  failed tag, GitHub release or npm publish.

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
