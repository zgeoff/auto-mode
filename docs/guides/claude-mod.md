# Claude permission mod

Try auto-mode in a separate Claude Code session before you use it on real work or ship a mod change.
Auto-mode can decide only on calls that Claude Code would otherwise ask you to approve.
Use a CLI and mod from the same release, or build both from the same checkout.
For a packaged install, start with the [README](../../README.md#install).

## Try the mod in a test session

A test session can run tools and send action details to your configured model providers.
Use a disposable Git checkout with no private data. Keep your usual Claude Code permission rules.
If you build from source, the build replaces the generated files in `dist/`.

1. If you're testing source changes, build the CLI from the auto-mode checkout.

   ```sh
   bun run build
   ```

2. Set up [Jev credentials](./configuration.md#choose-a-classifier-and-a-judge).
   If you use an environment variable, make it available to the Claude Code process.
   If you use a key helper to fetch the key on demand, the time it takes counts toward the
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

   The source command removes the temporary executable link and directory on exit. By default, the
   plugin looks up `auto-mode` on `PATH`. To select a specific matching build, set the plugin's
   `command` to the absolute path of that build's executable. Use one executable name or path.

4. Ask Claude to run `git status` using Bash. If Claude Code would ask and your auto-mode policy
   permits the action, expect the call to run and the debug log to show `evaluator verdict allow`.
   A [local shortcut](../architecture/decision-order.md#configured-denies-and-local-shortcuts) can
   allow the read without checking your Jev credentials. To check Jev, ask for
   `node -p "'permission test'"` through Bash and check the action diagnostics for a Jev response.

   Run the denial example only in the disposable checkout. The command can delete its local
   `main` branch.

5. From a topic branch in that checkout, ask Claude to try `git branch -D main` with
   [`main` protected](./configuration.md#set-the-tasks-write-scope).
   Expect an `Outside Task Scope` denial if the call reaches auto-mode. If Claude Code asks for
   approval, decline and check the logs.

6. Exit the test session. To stop loading the test mod, start your next session without the test
   `--plugin-dir`.

## When Claude Code asks for approval

1. Check Claude Code's debug log for the mod's status. If the CLI failed to start, check the plugin's
   executable setting and confirm that `auto-mode mod-path` points to the mod shipped with that CLI.
2. If you see `no usable verdict`, read the [action diagnostics](./diagnostics.md). Compare what
   you find with the [denial budget](../architecture/decision-order.md#retries-and-the-denial-budget)
   and the [timeout and failure behavior](../architecture/deadlines.md).
3. If Jev failed, check its credential source and the configured provider. When `decision.onFailure`
   is `"defer"`, Claude Code asks you for approval. When it is `"deny"`, the agent gets a denial
   and can try another route, subject to the denial budget.

## Check a mod change

1. Read the [permission contract](../architecture/overview.md#the-permission-prompt) and
   [Claude Code's mod events](https://code.claude.com/docs/en/plugins/mods/events) before changing
   what the mod sends or accepts. For prompt context or scope recording, see
   [user intent evidence](../architecture/user-intent-evidence.md) and
   [session activity](../architecture/task-scope.md#session-activity).
2. From the checkout, run the native checks with Claude Code on `PATH` to validate the plugin and
   run its tests without starting a session.

   ```sh
   bun --no-env-file scripts/check-claude-mod.ts
   ```

3. If the request or verdict changes, repeat the live test with the rebuilt CLI and mod before
   merging.
4. To test the return to manual approval, point `XDG_CONFIG_HOME` at an empty directory. Make sure
   neither the launch environment nor Claude Code settings supplies `TYPESAFE_API_KEY`. Start
   another test session and repeat the Bash call to `node -p "'permission test'"`. Expect the debug
   log to show `no usable verdict` and Claude Code to ask for approval.
