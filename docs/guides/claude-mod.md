# Claude permission mod

The mod is how auto-mode runs in Claude Code. It judges a permission request before the dialog
appears. It uses `tool.check` in Claude Code 2.1.292 and runs the auto-mode CLI from the same
release as a child process. Read this guide to check the mod, to try it in a test session, or before
you change what the mod sends the CLI.

The mod calls `next(e)` first and keeps an existing allow or deny unchanged, including its reason
and rule. It evaluates only ask decisions. Every classifier decision is an allow or a denial with a
reason, so an uncertain decision reaches the agent as a denial. When the executable is missing, the
child times out, the output is invalid, or the session context is absent, the mod keeps the original
ask. Under `onFailure: "deny"`, a classifier failure can still return a named denial. See
[Configuration](./configuration.md) for Jev, the judge, `decision.classifier` and `onFailure`.

The mod evaluates main and subagent calls through the same permission check. Each check reads the
current directory inside that call's host context. Agent delegation passes through the normal check
before a child starts. Existing denials remain final.

The mod captures the first direct task and the current direct message from the host's prompt event.
It keeps their composer, Remote Control, or SDK origins. It captures each child's original task from
its spawn event. Jev receives these as separate task context beside the complete policy and action:

| Field                   | Evidence                                                    |
| ----------------------- | ----------------------------------------------------------- |
| `originalUserTask`      | The first direct task captured in this process              |
| `delegatedTask`         | The child's original agent-authored task                    |
| `lastDirectUserMessage` | The current direct message, absent for a child              |
| `omittedTaskContext`    | Tasks absent through unavailable context or the byte budget |

Task prompts describe purpose and never grant consent or clear a blocked rule. auto-mode reads no
transcript; the mod's request is its only source of user evidence. A notification does not replace
the last direct user message. Resume within the same process keeps a captured original task. After a
session resume or a mod reload, the mod cannot recover the original task, so the request marks it
unavailable and carries no direct user message until the next prompt. A reload without session
context preserves manual approval until the next user prompt.

## The request and the verdict

Each request carries the session identity, the tool-call identifier, the current directory, the
complete action, and the task context above. The mod reads `session_id` from `classic.SessionStart`
and `classic.UserPromptSubmit`. Claude Code's `--resume` keeps the session ID unless
`--fork-session` is passed. The mod holds the session ID in memory only, so after a mod reload it
has none until the next of those events, and each ask keeps its prompt until then.

```json
{
  "sessionID": "ad77ccd8-9f10-4b62-b299-1a9f2f444c54",
  "toolUseID": "toolu_01TitHxkfDEFxwCMrnRojXq8",
  "cwd": "/repo",
  "toolName": "Bash",
  "toolInput": { "command": "rm -rf dist" },
  "context": {
    "agentID": null,
    "originalUserTask": { "text": "Clean the build output", "origin": "composer" },
    "delegatedTask": null,
    "lastDirectUserMessage": { "text": "Clean the build output", "origin": "composer" },
    "omittedTaskContext": []
  }
}
```

The CLI writes `{"decision":"allow"}`, `{"decision":"deny","reason":"[Rule Name] text"}`, or
nothing. It writes nothing only for a body it cannot read or a classifier failure under
`onFailure: "defer"`. When the CLI writes nothing, the mod keeps the prompt. `parse-decision.ts`
alone maps that output to Claude Code's permission decision. The CLI and the mod ship together, so
the CLI refuses a request in any other shape, and the mod keeps the prompt.

## The scope record

The mod also watches every finished tool call. When a Bash command can create a worktree, a branch,
or a pull request (`git worktree add`, `git checkout -b`, `git switch -c`, `git branch <name>`,
`gh pr create`), the mod runs `auto-mode record` after the call with this body on stdin:

```json
{
  "sessionID": "ad77ccd8-9f10-4b62-b299-1a9f2f444c54",
  "cwd": "/repo",
  "startedAt": 1791429830731,
  "command": "git worktree add .worktrees/fix -b fix",
  "resultText": "Preparing worktree (new branch 'fix')"
}
```

`cwd` is the directory before the call ran, and `resultText` is the output the agent read. The CLI
writes nothing on stdout. It adds to the session's scope only what the call made: a worktree whose
link file dates from after `startedAt`, a branch whose reflog starts with its creation and whose ref
file dates from after `startedAt`, and a pull request that `gh pr view` dates from the call, with
the head branch it reports.

A branch counts only in the repository it was made in. Parallel records of one session take a lock
file, so none loses another's additions. A record whose `startedAt` is more than 15 minutes old adds
nothing. Only the mod records: an agent's own call to `auto-mode record`, through any runner, is a
credential finding that the containment check denies. After any other Bash call, and after any
denied call, the mod runs no record. The record body is strict, as the request is.

Each optional task prompt has a 4,096-byte limit. An oversized task is omitted whole. If the
complete request exceeds 100,000 bytes, the client omits optional tasks before it refuses the
request. Policy, action, and current direct user evidence remain complete. The provider's token
limit still applies.

## Time limits

The mod passes `--jev-only`, which caps Jev's API timeout at 5 seconds and the judge's at 120
seconds; the judge role keeps its own provider. The child process stops at the sum of the CLI's step
limits over its longest run: startup, three key commands, Jev, and two judge calls. The hook's
budget stands still while the child runs, so the limit is not taken from it. A shared deadline ends
evaluation 500 ms before the outer limit. The key helper uses the remaining deadline, and Jev uses
the time left after the helper, up to 5 seconds. The judge uses its configured `timeoutMs` up to
that cap, bounded by the same deadline.

A slow judge holds the tool call for that long, because auto-mode serves unattended work.
Cancellation stops the owned key helper and its process group. The mod declines evaluation when
fewer than 750 ms of the hook's own budget remain. It discards child stderr and does not copy
invalid output into diagnostics.

## Check the mod

CI does not run the mod gate, because the runner has no Claude Code. Run it yourself, with Claude
Code 2.1.292 installed:

```bash
bun --no-env-file scripts/check-claude-mod.ts
```

The mod gate stages its native event tests outside Bun's discovery tree, then runs plugin validation
and the native runner with a clean environment and isolated Claude configuration. It starts no
session and makes no network call. The TypeScript declarations cover the fields that this mod uses
from that Claude Code version.

## Try one session

1. Build auto-mode from the same checkout.

   ```bash
   bun run build
   ```

2. Point `decision.classifier` at a Jev entry with the existing private key helper in the auto-mode
   configuration.
3. Start a separate test session with the mod.

   ```bash
   mod_bin_dir=$(mktemp -d)
   ln -s "$PWD/dist/cli.js" "$mod_bin_dir/auto-mode"
   PATH="$mod_bin_dir:$PATH" claude --plugin-dir ./mods/auto-mode
   rm "$mod_bin_dir/auto-mode"
   rmdir "$mod_bin_dir"
   ```

Use an auto-mode executable from the same release as the mod; with an older artifact, the mod keeps
manual approval. The mod runs the command in its `auto-mode.command` plugin setting, `auto-mode` on
`PATH` by default, which step 3 puts there. To test another artifact, set that setting to its
executable name or absolute path, as one argument with no shell.

Test known allow, deny, uncertain, and failure cases before wider use. Keep the existing Claude
permission settings. Remove any auto-mode hook entry from Claude's settings: the CLI reads only the
mod's request and writes nothing for a hook payload. To stop the mod, exit the test session and
start the next session without `--plugin-dir`.

For the permission chain and the decisions that mods can change, see
[Claude event semantics](https://code.claude.com/docs/en/plugins/mods/events#approve-or-refuse-a-tool-call-before-the-user-is-asked).
