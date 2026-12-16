# Claude permission mod

Try auto-mode in a separate Claude Code session before you use it on real work or ship a mod change.
Auto-mode can decide only on calls that Claude Code would otherwise ask you to approve.
Use [Claude Code 2.1.287 or later](https://code.claude.com/docs/en/plugins/mods/overview#turn-mods-on-or-off). Use a CLI and mod from the same release or checkout.
For a packaged install, start with the [README](../../README.md#install).

## Try the mod in a test session

Use a disposable Git checkout with no private data because Claude Code can run tools and auto-mode
can send action details to your configured model providers. Keep your usual Claude Code permission
rules.
If you build from source, the build replaces the generated files in `dist/`.

1. If you're testing source changes, build the CLI from the auto-mode checkout.

   ```sh
   bun run build
   ```

2. Set up [Jev credentials](./configuration.md#choose-a-classifier-and-a-judge).
   If you use an environment variable, make it available to the Claude Code process.
   If you fetch the key on demand with a key helper, the time spent fetching it counts toward the
   [evaluation deadline](../architecture/deadlines.md).

3. Start a fresh session in manual approval mode so you can see when Claude Code asks you to decide.
   For a packaged install, run the first command from the disposable checkout. For a source build,
   run the second from the auto-mode checkout and replace `/path/to/disposable-checkout` with the
   path to your disposable checkout.

   ```sh
   auto_mode_mod=$(auto-mode mod-path) &&
     claude --permission-mode default --debug --plugin-dir "$auto_mode_mod"
   ```

   ```sh
   (
     auto_mode_checkout=$PWD
     mod_bin_dir=$(mktemp -d) || exit
     trap 'rm -f "$mod_bin_dir/auto-mode"; rmdir "$mod_bin_dir"' EXIT
     ln -s "$auto_mode_checkout/dist/cli.js" "$mod_bin_dir/auto-mode" || exit
     cd /path/to/disposable-checkout || exit
     PATH="$mod_bin_dir:$PATH" claude --permission-mode default --debug \
       --plugin-dir "$auto_mode_checkout/mods/auto-mode"
   )
   ```

   The shell removes the temporary link and directory on exit. To use an absolute path in place of
   the `PATH` lookup, set **auto-mode executable** in Claude Code's [`/config` panel](https://code.claude.com/docs/en/plugins/manifest-reference#user-configuration) to the CLI's absolute path.

4. Add a temporary [ask rule](https://code.claude.com/docs/en/permissions#read-only-commands) for `Bash(git status)` in the disposable checkout.
   Ask Claude to run `git status` using Bash. Look for `evaluator invoked` in the debug log.
   If the call runs without that line, Claude Code allowed it first. If auto-mode allows the call,
   look for `evaluator verdict allow`. [Managed settings](https://code.claude.com/docs/en/permissions#extend-permissions-with-hooks)
   can still require approval.
   To check your Jev credentials, ask Claude to run `node -p "'permission test'"` using Bash.
   Look for a Jev response in the action diagnostics.

   Run the denial example only in the disposable checkout because you could delete its local
   `main` branch.

5. From a topic branch in that checkout, ask Claude to try `git branch -D main` with
   [`main` protected](./configuration.md#set-the-tasks-write-scope).
   Expect an `Outside Task Scope` denial if the call reaches auto-mode. If Claude Code asks for
   approval, decline and check the logs.

6. Remove the temporary ask rule. Exit the test session. Start your next session without the test
   `--plugin-dir`.

## When Claude Code asks for approval

1. Check Claude Code's debug log for the mod's status. If the CLI failed to start, check the plugin's
   executable setting and confirm that `auto-mode mod-path` points to the mod shipped with that CLI.
2. If you see `no usable verdict`, read the [action diagnostics](./diagnostics.md). Compare the
   diagnostics with the [denial budget](../architecture/decision-order.md#retries-and-the-denial-budget)
   and the [timeout and failure behavior](../architecture/deadlines.md).
3. If Jev failed, check its credential source and the configured provider. When `decision.onFailure`
   is `"defer"`, Claude Code asks you for approval. When it is `"deny"`, the agent gets a denial
   and can try another action, subject to the denial budget.

## Check a mod change

1. Read the [permission contract](../architecture/overview.md#the-permission-prompt) and
   [Claude Code's mod events](https://code.claude.com/docs/en/plugins/mods/events) before changing
   what the mod sends or accepts. For prompt context or scope recording, see
   [user intent evidence](../architecture/user-intent-evidence.md) and
   [session activity](../architecture/task-scope.md#session-activity).
2. Put Claude Code on `PATH`, then run its plugin checks from the checkout. You can validate and
   test the plugin without starting a session.

   ```sh
   bun --no-env-file scripts/check-claude-mod.ts
   ```

3. If the request or verdict changes, repeat the live test with the rebuilt CLI and mod before
   merging.
4. To check that Claude Code asks for approval again, point `XDG_CONFIG_HOME` at an empty directory. Set `XDG_STATE_HOME`
   to a fresh directory and `AUTO_MODE_DIAGNOSTICS_PATH` to a new log there. Leave
   `TYPESAFE_API_KEY` unset in both the launch environment and Claude Code settings. Start another
   test session. Ask Claude to run `node -p "'permission test'"` using Bash.
   If the call reaches auto-mode, expect an approval prompt and `no usable verdict` in the debug log.
