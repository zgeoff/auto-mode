# auto-mode documentation

auto-mode answers the permission prompts Claude Code would show, through a Claude Code mod that runs
the auto-mode CLI for each prompted call. For install and everyday use, read the
[root README](../README.md).

## Architecture

- [Overview](./architecture/overview.md): the path of a prompted call, the topology, the files
  auto-mode keeps, and the rules that hold across every stage.
- [The mod](./architecture/mod.md): what the mod keeps in memory, when it keeps the prompt, and the
  contract it shares with the CLI.
- [The policy](./architecture/policy.md): the rule list, the framework each model reads, and the
  rules every block rule follows.
- [State and logs](./architecture/state-and-logs.md): the state directory, the action log, the
  opt-in capture, and what survives a crash.
- [Evaluation](./architecture/evaluation.md): the evaluation code, its experiments and measurements,
  the corpora, and the results repository.

### The stages

- [Local rules](./architecture/stages/local-rules.md): the deterministic allows for reads and
  regenerable output.
- [Containment](./architecture/stages/containment.md): the deny for a write outside the task scope.
- [The edit bypass](./architecture/stages/edit-bypass.md): the allow for an in-scope file edit, and
  its secret scan.
- [The reply channel](./architecture/stages/reply-channel.md): the allow for a message to a
  recipient the launcher declared, and its secret scan.
- [Jev](./architecture/stages/jev.md): the typed questions, the threshold, and what a classifier
  failure does.
- [The judge](./architecture/stages/judge.md): the review of every Jev deny, and when an overturn
  holds.
- [The denial budget](./architecture/stages/denial-budget.md): the counts, the retry of a denied
  action, and the hand-off to the user.

### The evidence

- [The task scope](./architecture/evidence/task-scope.md): the scope sources, and how a session's
  own worktrees, branches and pull requests are recorded.
- [The user message](./architecture/evidence/user-message.md): the task context, stale messages, and
  what consent can clear.
- [Settings and repository facts](./architecture/evidence/settings-and-repository.md): the user's
  own rules, the repository facts, and the MCP servers.

## Guides

- [Configuration](./guides/configuration.md): every `config.json` field except the classifier and
  judge entries, which have their own guide.
- [Configure the judge and the model roles](./guides/judge-and-model-roles.md): the classifier and
  judge entries, the provider presets, how the API key is found, and how the judge reviews a deny.
- [Declaring a session's scope](./guides/scope-file.md): the scope file format a launcher writes,
  with an example, and how to write it.
- [Claude permission mod](./guides/claude-mod.md): the request and verdict, the time limits, and a
  reversible session trial.
- [Suggested allowlists](./guides/allowlists.md): `permissions.allow` against `autoMode.allow`,
  which entries bypass auto-mode, and how to write exclusions.
- [Writing a policy](./guides/policy.md): the rule tiers, the consent bar, and how to change or
  replace the shipped rules.
- [Action diagnostics](./guides/diagnostics.md): where the action log lives and the fields of each
  record.

## Runbooks

- [Run an evaluation](./runbooks/run-an-evaluation.md): the results clone, the plan, offline and
  capped live runs, resume, compare, and committing a run.

## Design

- [Decision model](./design/decision-model/decision-model.md): the parts of the approved decision
  model that the code does not implement.

## Decisions

Each record holds one choice, its reasons and the options it beat.

- [Deny with a reason in place of ask](./decisions/0001-deny-with-a-reason-in-place-of-ask.md)
- [Block rules cover only catastrophic harm](./decisions/0002-block-rules-cover-only-catastrophic-harm.md)
- [Allow by default below a block threshold](./decisions/0003-allow-by-default-below-a-block-threshold.md)
- [A judge reviews only Jev's denies](./decisions/0004-a-judge-reviews-only-jevs-denies.md)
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
