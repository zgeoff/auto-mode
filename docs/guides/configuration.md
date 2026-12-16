# Configure auto-mode

Put your settings in `~/.config/auto-mode/config.json`. If you set `XDG_CONFIG_HOME` to a nonempty value, use `$XDG_CONFIG_HOME/auto-mode/config.json`. Use the settings to choose which models auto-mode uses, where a task can write, and when Claude Code asks you to decide. To use the defaults, put `{}` in the file or leave the file out. If auto-mode cannot load its configuration, Claude Code keeps its permission prompt.

## Choose a classifier and a judge

Jev classifies actions that need a model. By default, auto-mode uses the `claude-code` judge with your local Claude login to review eligible denials. Keep `claude` on the `PATH` that the mod inherits, including when you use a judge that needs an API key. You may wait longer and use more of your provider's quota when auto-mode makes a second model call. Set `"judge": null` to skip review of eligible denials.

In `decision.classifier` and `decision.judge`, use names from `classifiers`. Use the `jev` kind for a classifier entry and one of the other kinds for a judge entry. When you omit `kind`, auto-mode uses the entry's name. You can select a built-in entry by name without adding it to `classifiers`. See the [provider presets](../../src/config/presets.ts) for the models, endpoints and key variables.

1. Choose a built-in judge such as `glm`, or give your custom judge a name and set `"kind": "messages"` for a Messages-compatible provider.
2. For a custom entry, replace the example API root, model and key variable with your provider's values.

   ```json
   {
     "classifiers": {
       "review": {
         "kind": "messages",
         "baseURL": "https://models.example.com",
         "model": "review-small",
         "apiKeyEnv": "REVIEW_API_KEY"
       }
     },
     "decision": { "judge": "review" }
   }
   ```

   For a compatible Jev endpoint, set `"kind": "jev"`. Put its API root in `baseURL` and the entry name in `decision.classifier`. Raise `timeoutMs` to wait longer for a slow endpoint, within [Claude Code's time limit](../architecture/deadlines.md).

3. Set `decision.judgeOverturns` to `"consent"` to let the judge overturn a denial only when your current request asks for that operation on that target. With the default, `"any"`, the judge can also overturn an eligible denial when it finds that the classifier misread the action. See the [decision order](../architecture/decision-order.md) for which denials qualify.

### Credentials

Auto-mode runs the key command as your user. If the helper prompts or takes longer than five seconds, auto-mode may have no key.

1. Supply each required key to the process that launches Claude Code. Use `apiKeyEnv` to name the variable. Use `apiKeyCommand` to fetch the key with a trusted helper when the variable is empty or unset.

   ```json
   {
     "classifiers": {
       "jev": {
         "apiKeyCommand": "op read 'op://<vault>/<item>/credential'"
       }
     }
   }
   ```

   Use a helper that exits successfully and prints the key to stdout. Auto-mode drops entries with a literal key field such as `apiKey`. Check the [action diagnostics](./diagnostics.md) to see whether auto-mode found the key. If review fails, including when the judge lacks a key or cannot start `claude`, auto-mode keeps the denial.

## Set the task's write scope

Leave `scopeSources` out to combine the current checkout (`cwd`), resources recorded for the session (`session`), and the [launcher's scope file](./scope-file.md) (`launcher`). Set `scopeSources` to replace that list. Auto-mode combines the resources from the sources you include. See [task scope](../architecture/task-scope.md) for how auto-mode applies that scope to writes.

Use a path glob to include matching paths in every task's scope. If you use a broad glob such as `~/projects/**`, you may include another task's worktree.

1. To include a shared scratch directory, keep the default sources and add a `globs` entry with a nonempty `paths` list. A leading `~/` expands to your home directory.

   ```json
   {
     "scopeSources": {
       "cwd": {},
       "session": {},
       "launcher": {},
       "scratch": { "kind": "globs", "paths": ["~/scratch/auto-mode/**"] }
     },
     "protectedBranches": ["release/**"]
   }
   ```

2. To protect branches beyond the default branch, put the patterns in `protectedBranches`. Auto-mode applies the list across repositories. Use a single `*` to match up to a slash, as in `release/*` for `release/2.0`. Use `**` to match across slashes, as in `release/**` for both `release/2.0` and `release/2.0/hotfix`.

## Tune denials and prompts

Lower `decision.blockThreshold` to deny at lower Jev scores. Raise it to allow more actions. Set it to a value greater than zero and at most one. You can [run an evaluation](../runbooks/run-an-evaluation.md) to check the effect on labelled actions.

When classification fails, auto-mode leaves the permission prompt with Claude Code by default (`decision.onFailure: "defer"`). Set `decision.onFailure` to `"deny"` to deny the action subject to the denial budget. Auto-mode also uses `decision.onFailure` when it cannot read or validate Claude rule settings. See [deadlines](../architecture/deadlines.md) for timeout behavior.

### Denial budget

Raise `consecutive` or `perSession` to give the agent more attempts before you see a permission prompt. Use positive whole numbers. Auto-mode tracks both counts per agent within the session. After the agent reaches either limit, auto-mode leaves the next denial to Claude Code and resets both counts. When auto-mode allows a call, it resets the consecutive count.

1. To allow five denials in a row and forty per agent in the session before a prompt, add this block.

   ```json
   { "decision": { "denialBudget": { "consecutive": 5, "perSession": 40 } } }
   ```

Auto-mode recalculates the counts under a lock when parallel calls update them. If you see `auto-mode: denial counts unavailable`, auto-mode could not update the counts and used the values it read earlier. See [session state](../architecture/session-state.md#concurrent-updates).

## Import Claude rules

By default, auto-mode imports the `autoMode` entries from `~/.claude/settings.json`, or from `settings.json` in a nonempty `CLAUDE_CONFIG_DIR`. If the settings file is missing, auto-mode imports no rules. See the [allowlist guide](./allowlists.md) for when to use `autoMode.allow` and when Claude Code's own permissions apply.

1. To import the rules from another file, set `policy.claudeSettingsPath` to its path. To disable rule import, set `policy.claudeSettingsPath` to `null`.
2. To replace the base rules or framework, set `policy.rulesPath` or `policy.frameworkPath` to the replacement file. To use the shipped version, omit the field or set it to `null`. See [writing a policy](./policy.md).

## Capture

You can record live requests and verdicts to build an evaluation corpus. Captures are off by default. Raw captures can contain credentials, private prompts and commands.

1. To start recording, add this block.

   ```json
   { "capture": { "enabled": true } }
   ```

2. Look for `requests-<date>.jsonl` under `$XDG_STATE_HOME/auto-mode/captures/`, or `~/.local/state/auto-mode/captures/` when the variable is empty or unset. To change the destination, set `capture.directory` to an absolute path outside a Git worktree. A leading `~/` expands to your home directory.
3. If you see `auto-mode: capture skipped:` or `auto-mode: capture unavailable`, check the destination and its permissions. See [action records](../architecture/action-records.md#request-captures) for what auto-mode can write there.
4. When you have enough requests, set `capture.enabled` to `false` or remove the block. To prepare data for sharing, follow [anonymise a capture into a corpus](../runbooks/run-an-evaluation.md#anonymise-a-capture-into-a-corpus).

## Validate a change

If you run a live permission check, auto-mode may send action details to your model providers.

1. Run `auto-mode print-prompt > /dev/null` in an environment that uses the same configuration path as Claude Code. Check stderr for errors and warnings. Auto-mode drops invalid entries in `classifiers` and `scopeSources`. It rejects the configuration if you select a dropped model or use an unknown key outside those entries.
2. If you changed the rules or framework, run `auto-mode print-prompt` to inspect the classifier's base policy. The command omits imported Claude rules and proposed actions.
3. If you changed providers or credentials, try a permission check with sample data that needs the model you changed. Use the [diagnostics guide](./diagnostics.md) to check whether the model ran and why it failed.
