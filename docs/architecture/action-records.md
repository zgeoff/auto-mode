# Action records

Auto-mode keeps routine diagnostics so the user can trace a permission check without saving the full request. The mod records what happened at the hook, and the CLI records how far the check got and what it decided. The user can opt in to request captures, which retain the tool call and task context as well as the verdict. The CLI checks and restricts the capture destination because those records can contain credentials and private text.

## Hook diagnostics

The mod writes short status messages to Claude Code's debug log, so the user can see why a check kept the prompt even when the CLI never ran. The mod includes the tool-use ID only when it matches the expected `call_` format. Keep tool input and subprocess output out of these messages so a failure cannot copy private text into Claude Code's log.

## Action diagnostics

With action diagnostics enabled, `auto-mode run` uses one invocation ID to pair start and result records across overlapping checks. A start can stand alone if the CLI stops before the result append. Malformed requests get no action records. If configuration loading or deadline validation fails after request parsing, the CLI tries to append a start and a deferred failure.

To group records without storing IDs, the CLI hashes the session ID, the combined session and child-agent IDs, and any tool-use ID. The main agent uses the session hash, which preserves grouping with records that predate agent hashes. The result records the verdict or deferral and any available deciding stage, denial counts, and classifier and review diagnostics. The classifier diagnostics record whether credential lookup succeeded and which source the CLI selected, without the credential value. For task evidence, keep the source of the original task, the presence of a delegated task, and the freshness of the last direct message, without their text. The result can reflect context that the classifier trimmed after the start record.

When a result includes judge diagnostics for a denial or a user-named grant, the CLI records the tool name and working directory as supplied and can keep a short input excerpt. Redact nested string values before serializing the input, since JSON escaping can hide a quoted credential from the secret scan. Scan the remaining values and the serialized input before shortening the excerpt, and drop the input if either scan still finds a secret. Redact the judge's overturn reason separately and drop it if a secret remains.

`AUTO_MODE_DIAGNOSTICS_PATH` overrides the action log's default destination in local state. An empty value disables it. A nonempty `AUTO_MODE_DEBUG_PATH` enables a separate log for the judge's configured model, answering model, and reported usage when available. Keep prompts and replies out of the usage log. Both writers request owner-only permissions on creation and leave existing permissions in place. A filesystem failure warns on stderr and lets evaluation continue.

## Request captures

When `capture.enabled` is true, the CLI can save the parsed request after classification returns, in the mod's format with its identifiers, tool input, and task text. Use the parser's output, which drops the last direct user message for a child agent and precedes changes that classification makes to the context. The record holds the deciding stage, the final verdict with any denial reason, and whether the denial budget handed the decision back to the user. The verdict is null when evaluation defers. The writer applies no diagnostic redaction to the capture.

The capture writer appends one JSON line to the file for the UTC day. It uses `capture.directory` or the default under local state and refuses relative paths and resolved destinations with a `.git` entry in the directory or a parent. Resolve the existing part of the path so the checkout check can find a linked worktree or a checkout behind a symbolic link, even when the destination does not exist. Check the resolved directory again after creation for a checkout marker.

Restrict the capture directory, the daily file, and the Git ignore file to the owner, including when reusing them. Refuse a symbolic link at either file name so it cannot redirect the write. Write the Git ignore rule before appending the capture so Git can ignore untracked captures in a separately configured work tree. The CLI emits any verdict before trying to capture the request, so a refusal or write failure can warn on stderr without changing the verdict or exit status.
