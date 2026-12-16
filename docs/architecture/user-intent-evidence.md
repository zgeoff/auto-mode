# User intent evidence

Auto-mode uses the original task and delegated work to determine what an agent is trying to do.
The latest direct user message can establish consent for the pending operation and its target.
The mod records where each prompt came from when Claude Code delivers it, so auto-mode can
distinguish the task from consent without reading a transcript. Keep that distinction through
classification and review.

```mermaid
flowchart LR
    P[Prompt hooks] --> M[Mod request]
    S[Spawn hook] --> M
    M --> C[CLI]
    L[Launcher evidence] --> C
    C --> J[Jev]
    C --> R[Judge review]
```

The original task is the first direct prompt the mod captures after startup or a clear. Delegated
work is the assignment an agent gives to an agent it starts. When the mod receives a relayed
prompt, it marks any stored direct message stale.

See [task scope](./task-scope.md) for how auto-mode establishes what a task owns, and
[decision order](./decision-order.md) for when a verdict goes to review or a retry reuses it.

## Prompt origins and agent identity

The prompt hooks recognise `composer`, `bridge` (Remote Control) and `sdk` as direct origins.
Treat other origins as relayed even if the text looks like a user instruction. The next direct
prompt replaces the stale message, even if the user sends the same words again.

The mod keeps prompts and assignments in memory across compaction of the same session. After a
resume or reload, update the latest message on the next direct prompt and leave the original task
unavailable. Use the classic prompt hook to recover the main session identity without importing
the prompt text. Ignore classic events with an agent ID when setting the main session identity.

The spawn hook keeps the first assignment for the returned agent ID. The mod looks up the agent by
the tool call ID and uses any assignment recorded for that agent. Keep Claude Code's prompt when
the call ID is unknown. When the mod evaluates a check without a call ID, it uses the main agent's
context.

## The opening prompt

The CLI gives no verdict for a request without a context object or with an unknown shape, so Claude
Code keeps the prompt. After validation, the CLI removes the latest direct user message from child
requests. A child can still use the original task to understand the work.

Claude Code can label a prompt passed on the command line as direct. The mod marks the first direct
prompt as opening, except after a clear in a running session. For a prompt marked as opening,
auto-mode checks `AUTO_MODE_SCOPE_FILE`. Treat the opening as agent-authored if the launcher
declares a reply channel. Do the same if the declaration is invalid or the read fails for a reason
other than a missing file, so bad launcher evidence cannot turn the launcher's words into consent.
Keep the opening in its original role if the file is missing or the declaration is valid and has
no reply channels.

Resolve the opening before checking scope or looking up a retry. In a spawned session, remove the
marked opening from the original task and the latest message. The main agent of that session can
use it as delegated work. Keep any assignment captured for a child and any later direct message
for the main agent. Match both the text and freshness of the resolved message before reusing a
prior denial.

## Evidence Jev and the judge can use

Send Jev, the classifier model, the task context and the current direct message separately.
Mark a missing original task or a missing child assignment as unavailable. Drop an oversized task
whole and mark it as omitted for budget. When the full request is too large, drop delegated work
before the original task. If the request still exceeds the limit, refuse it with
`request-too-large` so the action and user message stay whole. Task omissions by themselves
establish neither a denial nor an exception.

Jev sees any retained stale message in the task context. Instruct Jev to follow the restrictions
in that text and require a current message for consent. The judge receives the action and the
evidence for the denial, with the direct user message if it is current. Accept the judge's consent
ruling in the classifier only if the direct user message is current. The judge checks whether the
user asked for the pending operation on the target. A bare “yes” supplies no consent.

In containment, deny a write outside the task's scope if any finding is ineligible for consent
review, such as a protected branch, or if the name check cannot match every target to the current
message.
In consent review, the judge checks whether the user asked for the pending operation on all the
targets. A name alone could describe a source to read.
