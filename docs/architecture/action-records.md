# Action records

Use the routine diagnostics to trace a permission check without saving the full request. The mod
records what happened at the hook, and the CLI records how far the check got and what it decided.
Enable request captures to keep the tool call, task context, and verdict. The CLI checks and
restricts the capture destination because those records can contain credentials and private text.

See how to [configure captures](../guides/configuration.md#capture).

## Hook diagnostics

Look in Claude Code's debug log for the mod's short status messages. They can show why a check kept
the prompt when the CLI never ran. The mod includes the tool-use ID only when it matches the
expected `call_` format. Keep tool input and subprocess output out of these messages so a failure
cannot copy private text into Claude Code's log.

When a mistyped heading in the rules file leaves the CLI without a verdict, the mod tells the person
once, in a transcript line that Claude doesn't read. The mod builds that line from the file, the
line number and the right heading, and never shows the CLI's error text.

## Action diagnostics

With action diagnostics enabled, `auto-mode run` uses one invocation ID to pair start and result
records across overlapping checks. A start record can stand alone if the CLI stops before writing
the result. The CLI skips action records for malformed requests. If configuration loading or
deadline validation fails after request parsing, the CLI tries to append a start and a deferred
failure.

To group records without storing IDs, the CLI hashes the session ID, the combined session and
child-agent IDs, and any tool-use ID. The main agent uses the session hash, so its records group
with records that carry no agent hash. In the result, look for the verdict or deferral and, when
available, the deciding stage, denial counts, and diagnostics from the classifier and review. In the
classifier diagnostics, you can see whether credential lookup succeeded and which source the CLI
selected. Keep the credential value out of these diagnostics. Record where the original task came
from, whether there was a delegated task, and how recent the last direct message was. Keep the text
of the tasks and message out of the diagnostics. The CLI can base the result on context the
classifier trimmed after the start record.

In the judge diagnostics for a denial or a user-named grant, record the tool name and working
directory as supplied. You can keep a short input excerpt. Scan the input for secrets before JSON
escaping or shortening can hide them. Drop the input or overturn reason if a secret remains after
redaction.

`AUTO_MODE_DIAGNOSTICS_PATH` overrides the action log's default destination in local state. Set
`AUTO_MODE_DIAGNOSTICS_PATH` to an empty value to disable the action log. A nonempty
`AUTO_MODE_DEBUG_PATH` enables a separate log for the judge's configured model, answering model, and
reported usage when available. Keep prompts and replies out of the usage log. Both writers request
owner-only permissions on creation and leave existing permissions in place. If a filesystem
operation fails, the CLI warns on stderr and continues evaluation.

## Request captures

When `capture.enabled` is true, the CLI can save the parsed request after classification returns, in
the mod's format with its identifiers, tool input, and task text. Save the parser's output with the
context as it stood before classification. For a child agent, the parser drops the last direct user
message. In the capture, record the deciding stage, the verdict with any denial reason, and whether
the denial budget handed the decision back to the user. The verdict is null when evaluation defers.
The writer applies no diagnostic redaction to the capture.

The capture writer appends one JSON line to the file for the UTC day. It uses `capture.directory` or
the default under local state and refuses relative paths and resolved destinations with a `.git`
entry in the directory or a parent. Resolve the existing part of the path so the checkout check can
find a linked worktree or a checkout behind a symbolic link, even when the destination does not
exist. After creating the directory, check the resolved path again for a checkout marker.

Restrict the capture directory, the daily file, and the `.gitignore` file to the owner, including
when reusing them. Refuse to write if either file path is a symbolic link, because the link can
redirect the write. The CLI can miss a Git work tree without a checkout marker. Before appending,
replace the contents of the directory's `.gitignore` with `*` so Git skips untracked captures. Write
any verdict before trying to capture the request. If the CLI refuses or fails to write the capture,
it can warn on stderr and keep the verdict and exit status.
