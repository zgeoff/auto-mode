<div align="center">
  <h1>auto-mode</h1>
  <p>
    <a href="https://www.npmjs.com/package/auto-mode"><img src="https://img.shields.io/npm/v/auto-mode" alt="npm version"></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>
  <p><a href="./docs/README.md">Documentation</a> · <a href="./docs/guides/claude-mod.md">Claude permission mod</a></p>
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

- **[Free passes](./docs/architecture/decision-order.md#configured-denies-and-local-shortcuts):** read-only calls and build-output
  cleanup can clear with no model call when you configure no deny rules and the cleanup is in scope.
- **[Inside the lines](./docs/architecture/task-scope.md#writes-outside-scope):** a write outside the task's own
  worktrees, branches and pull requests can be denied before any model sees it.
- **[Jev, then a second look](./docs/architecture/decision-order.md#denials-jev-sends-to-the-judge):** the judge reviews eligible Jev
  denials and can overturn them for consent or, when settings permit, for a misread.
- **[Three strikes](./docs/architecture/decision-order.md#retries-and-the-denial-budget):** an agent that keeps getting
  denied comes back to you.
- **[Your rules too](./docs/guides/policy.md):** the policy is plain text you can replace, and the
  rules in your Claude settings join it.
- **[A scope from the launcher](./docs/guides/scope-file.md):** a program that starts agents can
  declare each session's worktrees, branches and reply channels in a file.

## Library

You can call auto-mode's core APIs from your own code. `parseActionRequest` reads the request the
mod sends the CLI ([the contract](./docs/architecture/overview.md#the-permission-prompt)), and `classifyAction`
runs it through [the stages](./docs/architecture/decision-order.md) from the
local rules to the judge. Pass the two options in the example to apply the denial budget and write
the action log, as the CLI does.

[Test a policy with the library](./docs/guides/policy.md#test-with-the-library)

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

## Documentation

Read [docs/](./docs/README.md) for the architecture and the guides, and the
[configuration guide](./docs/guides/configuration.md) for examples.

## Licence

MIT.
