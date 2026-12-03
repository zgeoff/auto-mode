<div align="center">
  <h1>auto-mode</h1>
  <p>
    <a href="https://www.npmjs.com/package/auto-mode"><img src="https://img.shields.io/npm/v/auto-mode" alt="npm version"></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>
</div>

**auto-mode** tries to mitigate the risk of leaving Claude Code unattended while its main agent runs
on a model other than Claude.

auto-mode runs as a Claude Code mod, loosely modelled on Anthropic's native auto mode. It pairs a
fast decision model, TypeSafe's Jev, with a judge model that reviews each Jev deny to cover Jev's
shortcomings. Jev is the only decision model it accepts, and you pick the judge, such as Claude
Sonnet through your Claude login or Haiku through an Anthropic API key.

## Install

auto-mode needs node 24 or later, Claude Code, and a TypeSafe API key for Jev. Read
[the rules](./policy/rules.md) before you start a session with the mod.

```sh
npm i -g auto-mode
export TYPESAFE_API_KEY=<your TypeSafe API key>
claude --plugin-dir "$(auto-mode mod-path)"
```

In place of the variable, you can point the configuration at a command that prints the key. To set
up the mod and try it in a session you can undo, read
[Claude permission mod](./docs/guides/claude-mod.md).

## Features

- **Local rules** allow read-only calls and build-output cleanup without a model call
  ([local rules](./docs/architecture/stages/local-rules.md)).
- **Containment** denies a write outside the task's own worktrees, branches and pull requests
  ([containment](./docs/architecture/stages/containment.md)).
- **The edit bypass** allows an in-scope file edit once a secret scan finds nothing
  ([the edit bypass](./docs/architecture/stages/edit-bypass.md)).
- **The reply channel** allows a message to a recipient the session's launcher declared as its own
  ([the reply channel](./docs/architecture/stages/reply-channel.md)).
- **Jev** judges the remaining calls against the shipped rules and your own
  ([Jev](./docs/architecture/stages/jev.md)).
- **The judge**, on by default, reviews every Jev deny, and overturns it when your last message
  asked the main agent for exactly this action, or when no rule covers the action
  ([the judge](./docs/architecture/stages/judge.md)).
- **The denial budget** hands a call back to you when an agent keeps getting denied
  ([the denial budget](./docs/architecture/stages/denial-budget.md)).
- **Your own rules** from your Claude settings join the policy as block rules
  ([settings and repository facts](./docs/architecture/evidence/settings-and-repository.md)).
- **Action diagnostics** record how each call was decided, without the command or the prompt
  ([action diagnostics](./docs/guides/diagnostics.md)).

To learn how the rules clear and how to change them, read
[Writing a policy](./docs/guides/policy.md).

## Library

You can call auto-mode's core APIs from your own code. `parseActionRequest` reads the request the
mod sends the CLI ([the contract](./docs/architecture/mod.md#the-contract)), and `classifyAction`
runs it through [the stages](./docs/architecture/overview.md#the-path-of-a-prompted-call) from the
local rules to the judge. Pass the two options in the example to apply the denial budget and write
the action log, as the CLI does.

```ts
import { classifyAction, loadConfig, parseActionRequest } from 'auto-mode';

const request = parseActionRequest(body);

if (request !== null) {
  const outcome = await classifyAction(request, await loadConfig(), {
    budget: true,
    actionLog: true,
  });
}
```

## Configuration

For the judge, the provider presets and the credentials, read the
[judge and model roles](./docs/guides/judge-and-model-roles.md) guide. For every other field, read
the [configuration](./docs/guides/configuration.md) guide.

## Documentation

For the architecture and the user guides, read [docs/](./docs/README.md).

## Licence

MIT.
