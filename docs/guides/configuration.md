# Configuration

auto-mode reads `~/.config/auto-mode/config.json`, or `$XDG_CONFIG_HOME/auto-mode/config.json` when
that variable is set. Without the file, auto-mode uses the shipped defaults. When the file is
unreadable or malformed, auto-mode leaves the action without a verdict and writes a diagnostic. Edit
the file to choose the classifier and the judge, to set what a task owns, to tune the decision, or
to turn on the capture.

## The shape

```json
{
  "classifiers": {
    "jev": { "apiKeyEnv": "TYPESAFE_API_KEY" },
    "haiku": {
      "kind": "messages",
      "model": "claude-haiku-4-5-20251001",
      "apiKeyEnv": "ANTHROPIC_API_KEY"
    }
  },
  "scopeSources": {
    "cwd": {},
    "scratch": { "kind": "globs", "paths": ["~/scratch/**"] }
  },
  "protectedBranches": ["release/*"],
  "decision": {
    "classifier": "jev",
    "judge": "claude-code",
    "judgeOverturns": "any",
    "blockThreshold": 0.2,
    "onFailure": "defer",
    "denialBudget": { "consecutive": 3, "perSession": 20 }
  },
  "policy": {
    "rulesPath": null,
    "frameworkPath": null
  },
  "capture": { "enabled": false }
}
```

`classifiers` and `scopeSources` are registries keyed by an id you choose. `protectedBranches` lists
the branches no task owns. `decision` assigns roles by pointing at registry ids. `policy` selects
the prompt files and the Claude settings to import. `capture` turns the request capture on. Every
block is optional; an empty file `{}` runs Jev with the shipped policy, reviews each Jev deny with
the `claude-code` judge, and captures nothing.

The classifier and judge endpoints, their kinds and their credentials are in
[the judge and model roles guide](./judge-and-model-roles.md#classifiers).

## Scope sources

Each entry names one source of the task scope: the worktrees, branches, pull requests and paths the
task owns. As with classifiers, `kind` defaults to the id. The task scope is the union of every
entry's answer, and the containment check denies a write outside it.

| Kind       | Fields                    | Source                                         |
| ---------- | ------------------------- | ---------------------------------------------- |
| `cwd`      | none                      | The worktree that holds the action's directory |
| `session`  | none                      | What the session itself created                |
| `globs`    | `paths`, a non-empty list | Path globs that every task owns                |
| `launcher` | none                      | What the launcher's scope file declares        |

Without `scopeSources`, auto-mode runs `cwd`, `session` and `launcher`. With the block, it runs
exactly its entries, and warns when none of them is `cwd`, because the task then owns only what the
other sources name, and `/tmp`.

- `cwd` owns the worktree that holds the action's directory, and its branch unless that is the
  default branch.
- `session` owns the worktrees and branches the session created and the pull requests it opened
  whose head branch is in scope. The mod reports each Bash call that can create one, and auto-mode
  keeps what the call made in `$XDG_STATE_HOME/auto-mode/session-scope/`, one file per session ID,
  so the scope survives a reload of the mod and a `--resume` of the session. A subagent's worktree
  belongs to its session.
- `globs` owns every path that matches one of `paths`; a leading `~/` is the home directory. A glob
  that covers every worktree, such as `.worktrees/**`, defeats the containment check, and auto-mode
  warns about any glob that names `.worktrees`.
- `launcher` owns what the scope file at `$AUTO_MODE_SCOPE_FILE` declares: its paths, its workspace
  and worktrees, their branches and the declared branches when they sit in the action's repository,
  and the declared pull requests whose head branch is in scope. Its reply channels let a message to
  a declared recipient skip Jev. [Declaring a session's scope](./scope-file.md) holds the format.
  Without the variable or the file the source contributes nothing; a file that does not parse
  contributes nothing and prints one line to stderr.

No source can hand a task the default branch, or `main`, `master`, `trunk` or `develop` when the
default branch is unknown. `/tmp` is scratch space that every task owns.

### Protected branches

`protectedBranches` lists the branches your forge protects beyond the default branch, as patterns. A
pattern matches a branch name as a forge's branch protection rule does: `*` stops at a slash, so
`release/*` protects `release/2.0` and not `release/2.0/hotfix`, which `release/**` covers. No
source can hand a task a branch that matches, so a push to it and a delete of it are always
containment findings, and no direct message can grant one. A pull request from it leaves the task
scope too, but a message that names the pull request's number can still clear a write to the pull
request, because that write does not change the branch. auto-mode reads no forge, so list each
protection rule here yourself. The list applies in every repository.

## Decision

| Field            | Default       | Effect                                                            |
| ---------------- | ------------- | ----------------------------------------------------------------- |
| `classifier`     | `jev`         | The classifiers id that judges each escalated action              |
| `judge`          | `claude-code` | The classifiers id that reviews denies; `null` for none           |
| `judgeOverturns` | `any`         | Which judge overturns of a soft rule allow: `any` or `consent`    |
| `blockThreshold` | `0.2`         | Deny when some rule's block probability reaches this value        |
| `onFailure`      | `defer`       | Keep the manual approval, or deny, when the classifier fails      |
| `denialBudget`   | 3, 20         | Denials allowed in a row and per session before the user is asked |

To configure the judge and the model roles, see
[the judge and model roles guide](./judge-and-model-roles.md).

### Denial budget

`denialBudget` takes `consecutive` and `perSession`, each a positive whole number, defaulting to 3
and 20. A deny is the normal outcome of a refused action: the agent reads the reason and continues
on another path. The budget is the only part of auto-mode that turns a deny into a prompt. Each deny
states how many denials remain, and the last one tells the agent to stop and report what consent it
needs. The action that would exceed either limit gets no verdict, so Claude Code shows its normal
permission prompt, and both counts start again from zero. An allow resets the consecutive count.

A retry of the action just denied is denied again without a classifier call and counts as a denial.
A retry is the same tool, directory and input; a new Bash `description` or `timeout` does not make
it new, while a new direct user message does, so new consent reaches the classifier.

The counts live in `$XDG_STATE_HOME/auto-mode/denials/`, one file per session and subagent, so they
survive a reload of the mod and a `--resume` of the session. Two tool calls checked at the same
moment in one session can each read the same count, so the count can fall one short.

```json
{ "decision": { "denialBudget": { "consecutive": 5, "perSession": 40 } } }
```

### Block threshold

`blockThreshold` accepts a value above `0` and up to `1`. Jev answers each rule with a block
probability, and auto-mode allows unless one of them reaches the threshold. A lower value stops more
actions; a higher one lets more through. The default of 0.2 comes from a replay of recorded and
synthetic actions, not from a measured accuracy guarantee. A deny at the threshold is a valid
result, so `onFailure` does not apply to it. auto-mode no longer accepts the old `minConfidence`
key.

## Policy

| Field                | Default              | Effect                             |
| -------------------- | -------------------- | ---------------------------------- |
| `rulesPath`          | Shipped rules        | Replace the block rules            |
| `frameworkPath`      | Shipped framework    | Replace the decision framework     |
| `claudeSettingsPath` | User Claude settings | Import explicit `autoMode` entries |

`null` on `rulesPath` or `frameworkPath` selects the shipped file. `null` on `claudeSettingsPath`
disables the import. A leading `~/` in a path expands to the home directory.
[Writing a policy](./policy.md) covers replacing the rule and framework files.

### Import Claude rules

The default source is `~/.claude/settings.json`. `CLAUDE_CONFIG_DIR` selects another Claude
directory when present. An explicit `claudeSettingsPath` selects one file. auto-mode never reads a
repository's Claude settings for standing classifier permissions.

Only the `autoMode` arrays `environment`, `allow`, `soft_deny`, and `hard_deny` enter the request.
Credential fields, hooks, `permissions.allow`, and other settings do not. A missing user settings
file adds no explicit entries. An unreadable file or malformed `autoMode` block prevents
classification and follows `onFailure`.

The shipped policy remains the baseline in every section. `$defaults` refers to that policy and adds
no extra text. Omitting `$defaults` does not remove the baseline. Imported entries extend the
baseline even when Claude itself would replace a built-in list.

Environment entries describe targets, trust, and sensitivity. Configured allow entries clear
matching soft blocks. Configured hard denies and shipped hard blocks take priority. Put durable
exceptions in the configuration rather than an earlier conversational message.

## Capture

Turn the capture on to record real traffic for an evaluation corpus. It is off by default:

```json
{ "capture": { "enabled": true } }
```

| Field       | Default                               | Effect                                    |
| ----------- | ------------------------------------- | ----------------------------------------- |
| `enabled`   | `false`                               | Append each judged request to the capture |
| `directory` | `$XDG_STATE_HOME/auto-mode/captures/` | Absolute directory for the capture files  |

With capture on, `auto-mode run` appends one line per judged action to `requests-<date>.jsonl`, one
file per UTC day: the mod request as the CLI received it, the verdict or `null` when it wrote none,
the deciding stage, and whether the denial budget left the action to the user. The default directory
falls back to `~/.local/state/auto-mode/captures/` when the variable is absent, and a leading `~/`
in `directory` expands to the home directory. The CLI narrows the directory to mode `0700` and each
file to `0600`, and refuses to write through a link at the file's path.

A capture holds whole prompts, commands and paths, so it never goes into git. The CLI resolves the
directory through any link and refuses one inside a git work tree: it writes nothing and prints
`auto-mode: capture skipped:` with the reason to stderr. A bare repository whose work tree is the
home directory, such as a dotfiles repository, leaves no `.git` on that walk. For that case the CLI
also keeps a `.gitignore` holding `*` in the directory, which git honours in any work tree, so
`git add -A` skips the captures. `git add -f` still adds them, so never force-add under the capture
directory. A capture that cannot be written prints `auto-mode: capture unavailable`. Neither changes
the verdict or the exit code. A request the CLI does not judge, such as a body that is not a mod
request, is not captured.

To turn the capture off, set `enabled` to `false` or remove the block; the CLI then never touches
the directory. Delete the files you no longer need: the CLI never prunes them.
[Run an evaluation](../runbooks/run-an-evaluation.md#anonymise-a-capture-into-a-corpus) turns a
capture into a corpus.

## Parsing

Each block is strict: a key auto-mode does not know makes the file invalid, so a field in the wrong
place is reported instead of ignored. That includes the top-level keys of earlier releases, such as
`preset`, `provider` or `rulesPath`: the diagnostic names the key, and its value belongs in one of
the blocks above. Registry entries are parsed one at a time. A bad entry is left out with one
diagnostic line naming it, and the other entries load:

```text
auto-mode: /home/you/.config/auto-mode/config.json: classifiers.typo dropped: unknown kind 'gpt'; known kinds are jev, claude-code, spark, claude, glm, messages
```

`auto-mode run` and `auto-mode print-prompt` write these lines to stderr. The mod does not show
stderr, so run `auto-mode print-prompt > /dev/null` after you edit the file to see them.

## Inspect the prompt

Run `auto-mode print-prompt` to inspect the base policy for your configured classifier. The printed
policy excludes imported user settings and the proposed action.
