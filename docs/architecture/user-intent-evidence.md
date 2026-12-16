# User intent evidence

The original task and delegated work tell auto-mode what an agent is trying to do. The latest
direct user message can also establish consent for the pending operation and its target. The mod
captures where the words came from as Claude Code delivers them, so auto-mode can make that
distinction without reading a transcript. Keep that distinction through classification and review.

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

The mod keeps prompts and assignments in memory across compaction of the same session. On resume
or reload it leaves the original task unavailable, so the next direct prompt can update the latest
message without becoming the original task. The classic prompt hook can recover the main session
identity without importing its text. The mod ignores classic events with an agent ID when setting
that identity.

The spawn hook keeps the first assignment for the returned agent ID. The mod looks up the agent by
the tool call ID and uses any assignment recorded for that agent. An unknown call ID leaves Claude
Code's prompt in place. When the mod evaluates a check without a call ID, it uses the main agent's
context.

## The opening prompt

The CLI gives no verdict for a request without a context object or with an unknown shape, so Claude
Code keeps the prompt. After validation, the CLI removes the latest direct user message from child
requests. A child can still use the original task to understand the work.

Claude Code can label a prompt passed on the command line as direct. The mod marks the first direct
prompt as opening, except after a clear in a running session. For marked text, auto-mode checks
`AUTO_MODE_SCOPE_FILE`. A declared reply channel tells it to treat the opening as agent-authored.
It treats an invalid declaration or a read error other than a missing file the same way, so bad
launcher evidence cannot turn the launcher's words into consent. An absent file or a valid
declaration without reply channels leaves the opening in its original role.

Resolve the opening before checking scope or looking up a retry. In a spawned session, remove the
marked opening from the original task and the latest message. The main agent of that session can
use it as delegated work. Keep any assignment captured for a child and any later direct message
for the main agent. Preserve the resolved message's text and freshness in retry matching so that
a change in either prevents reuse of the prior denial.

## Evidence Jev and the judge can use

Jev, the classifier model, gets task context and a separate slot for the current direct message.
Mark a missing original task or a missing child assignment as unavailable. Mark an oversized task
as omitted for budget and drop it whole. When the full request is too large, drop delegated work
before the original task. If it still exceeds the limit, refuse it with `request-too-large` so the
action and user message stay whole. Task omissions by themselves establish neither a denial nor
an exception.

Jev sees any retained stale message in the task context. Its instructions tell it to respect
restrictions in that text and require a current message for consent. The judge receives the action
and the evidence for the denial, with the direct user message if it is current. For consent, the
judge must find a request for the pending operation on the target, so a bare “yes” supplies no
consent. The caller holds the denial if the judge claims consent without a current message.

For a write outside the task's scope, containment denies the action if any finding is ineligible
for consent review, such as a protected branch, or if the current message fails the name check
for any target. In consent review, the judge checks whether the user asked for the operation on
all the targets. A name alone could describe a source to read. Consent applies to the pending
action.
