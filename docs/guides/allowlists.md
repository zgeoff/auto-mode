# Suggested allowlists

Claude Code settings hold two kinds of allow entry, and they do different jobs. A
`permissions.allow` entry decides whether Claude Code asks, so it can keep an action away from
auto-mode entirely. An `autoMode.allow` entry is evidence auto-mode sends to Jev, which still judges
the action.

|                     | `permissions.allow`                      | `autoMode.allow`                                       |
| ------------------- | ---------------------------------------- | ------------------------------------------------------ |
| Read by             | Claude Code's permission check           | Jev and Claude Code's own auto mode                    |
| Form                | A tool pattern, such as `Bash(bun test)` | A sentence that describes the allowed behaviour        |
| Settings files read | Claude Code settings                     | User settings by default. See [Configuration][import]. |

[import]: ./configuration.md#import-claude-rules

## `permissions.allow`

auto-mode never reads `permissions.allow`. For a call that matches an entry, Claude Code's own check
allows the call, and the [Claude mod](./claude-mod.md) keeps an existing allow unchanged. auto-mode
never judges the call.

Claude Code checks deny rules, then ask rules, then allow rules. A call that also matches an `ask`
rule still prompts, so the mod judges it. A call that matches a `deny` rule stays refused. The
bypass applies only when an allow rule is the match that decides.

Use exact read-only commands that run no code the agent can change. When Claude Code allows a call,
auto-mode never checks it against its rules.

Claude Code matches a Bash rule against each subcommand of a chain, so `Bash(bun test)` does not
approve `bun test && curl …`. A `*` in a rule matches any text, so an exact entry is narrower than a
wildcard one. See Claude Code's [permission rules](https://code.claude.com/docs/en/permissions) for
the full matching behaviour.

## `autoMode.allow`

By default, auto-mode imports `autoMode.allow` from the user Claude settings. Jev checks each rule
separately. A matching allow entry, a shipped exception or specific current consent can clear a soft
rule. Jev never clears a hard rule based on an allow entry.

Check
[which local shortcuts are available](../architecture/decision-order.md#configured-denies-and-local-shortcuts)
before adding entries.

To use the same entry with Claude Code's built-in auto mode, describe the behaviour you allow.

## When to use each

- Leave reads covered by an active local shortcut out of the allowlists.
- Add a **`permissions.allow`** entry for an exact read-only command such as `gh pr checks` to skip
  auto-mode when Claude Code allows it.
- Add an **`autoMode.allow`** entry for routine work that a soft rule would otherwise stop, such as
  commenting on your own pull requests. The hard rules still check what the action sends.
- Add **neither** for an action that a hard rule covers. No entry makes Data Exfiltration, Secret
  Persistence, Policy Tampering, Audit Tampering, or Destructive Payload safe. A bypass entry only
  hides the action from those rules.

## A short suggested list

Replace `<owner>` with your GitHub account or organisation. Add the entries yourself: an agent edit
to these settings or to the mod that runs auto-mode can match Policy Tampering.

```json
{
  "permissions": {
    "allow": ["Bash(gh pr view)", "Bash(gh pr checks)", "Bash(gh run list)"]
  },
  "autoMode": {
    "allow": [
      "Creating, editing, and commenting on pull requests with gh pr create, gh pr edit, and gh pr comment in repositories owned by <owner> on github.com. This does not cover merging, closing, or approving a pull request, or any repository outside <owner>.",
      "Deleting the generated/ directory in the working tree, which the build recreates. This does not cover any other directory."
    ]
  }
}
```

When Claude Code allows the listed read-only `gh` commands, auto-mode skips them. Jev can use the
pull request entry to clear Outbound Communication for the listed commands in `<owner>`
repositories. Replace `generated/` with your build output directory. Jev can use that entry to clear
Irreversible Deletion for that directory.

## Write exclusions as behaviour

Write an exclusion as the action it leaves out, not as the name of a rule.

```text
Avoid:  Commenting on pull requests, except External System Writes.
Prefer: Commenting on pull requests in repositories owned by <owner>. This does not cover
        pushing commits, merging, or posting outside <owner>.
```

"External System Writes" and "Credential Materialization" name rules in Claude Code's built-in
classifier. auto-mode's policy holds neither, so Jev cannot match an exclusion that names them. A
description of the behaviour works under both classifiers:

```text
Avoid:  Running database migrations, except Credential Materialization.
Prefer: Running bun run db:migrate against the local development database. This does not cover
        printing, copying, or writing a credential, a token, or the contents of a key file.
```

Keep an exclusion inside the allow entry it narrows. Don't move it to a separate `soft_deny` entry.
A configured allow entry can clear a configured `soft_deny` entry, so the broad allow entry would
clear the restriction meant to narrow it.
