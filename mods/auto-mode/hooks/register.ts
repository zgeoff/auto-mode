import { CLI_LIMITS } from '../contract/cli-limits.ts';
import type { ModScopeRecord } from '../contract/types.ts';
import { buildActionRequest } from './build-action-request.ts';
import { buildPromptContext } from './build-prompt-context.ts';
import { formatNotice } from './format-notice.ts';
import { isScopeCommand } from './is-scope-command.ts';
import { isToolInput } from './is-tool-input.ts';
import { parseDecision } from './parse-decision.ts';
import { parseNotice } from './parse-notice.ts';
import type { ModOn, ModOptions, PromptContext } from './types.ts';

const RECORD_TIMEOUT_MS = 8000;

export function register(on: ModOn, options: ModOptions): void {
  const activeCalls = new Map<string, string | null>();
  const delegatedTasks = new Map<string, string>();

  let prompts: PromptContext = buildPromptContext(null, { source: 'reload' });

  // The person sees a notice once, because the mistake holds for every call.
  let shownNotice: string | null = null;

  // An organization's Claude Code keeps every classic event from a mod the user
  // installed, so the mod reads the session through the session events alone.
  on('session.start', async ($, event, next) => {
    const turns = await $.session.turns();

    prompts = buildPromptContext(null, { source: turns === 0 ? 'startup' : 'resume' });

    return next(event);
  });

  on('session.end', (_api, event, next) => {
    if (event.reason === 'clear' || event.reason === 'resume') {
      prompts = buildPromptContext(null, { source: event.reason });

      delegatedTasks.clear();

      shownNotice = null;
    }

    return next(event);
  });

  on('prompt.submit', (_api, event, next) => {
    prompts = buildPromptContext(prompts, event);

    return next(event);
  });

  on('agent.spawn', async (_api, event, next) => {
    const result = await next(event);

    if (result.agentId !== undefined && !delegatedTasks.has(result.agentId)) {
      delegatedTasks.set(result.agentId, event.prompt);
    }

    return result;
  });

  on('tool.call', async ($, event, next) => {
    if (event.tool_use_id === undefined) {
      return next(event);
    }

    activeCalls.set(event.tool_use_id, event.agentId ?? null);

    const command =
      event.tool === 'Bash' && typeof event.command === 'string' && isScopeCommand(event.command)
        ? event.command
        : null;

    const startedAt = Date.now();

    const session =
      command === null ? null : { id: await $.session.id(), cwd: await $.session.cwd() };

    let result;

    try {
      result = await next(event);
    } finally {
      activeCalls.delete(event.tool_use_id);
    }

    if (command !== null && session !== null && result.deny === undefined) {
      const executable = typeof options.command === 'string' ? options.command : 'auto-mode';

      const request: ModScopeRecord = {
        sessionID: session.id,
        cwd: session.cwd,
        startedAt,
        command,
        resultText: result.text ?? '',
      };

      try {
        await $.process.run([executable, 'record'], {
          timeoutMs: RECORD_TIMEOUT_MS,
          stdin: JSON.stringify(request),
        });
      } catch {
        $.ui.log('auto-mode: session scope not recorded; subprocess failure', { to: 'debug' });
      }
    }

    return result;
  });

  on('tool.check', async ($, event, next) => {
    const decided = await next(event);

    const actionID =
      event.tool_use_id !== undefined && /^call_[\da-f]{24,32}$/u.test(event.tool_use_id)
        ? event.tool_use_id
        : 'unavailable';

    const logPrefix = `auto-mode action ${actionID}:`;

    if (decided.decision !== 'ask') {
      return decided;
    }

    if (next.signal.aborted) {
      $.ui.log(`${logPrefix} evaluation skipped; cancelled`, { to: 'debug' });

      return decided;
    }

    if (next.budget.remainingMs < 750) {
      $.ui.log(`${logPrefix} evaluation skipped; insufficient budget`, { to: 'debug' });

      return decided;
    }

    try {
      const sessionID = await $.session.id();
      const cwd = await $.session.cwd();

      const agentID = event.tool_use_id === undefined ? null : activeCalls.get(event.tool_use_id);

      if (agentID === undefined) {
        $.ui.log(`${logPrefix} evaluation skipped; untracked tool call`, { to: 'debug' });

        return decided;
      }

      if (!isToolInput(event.input)) {
        $.ui.log(`${logPrefix} evaluation skipped; tool input is not an object`, { to: 'debug' });

        return decided;
      }

      const command = typeof options.command === 'string' ? options.command : 'auto-mode';
      const childTimeoutMs = CLI_LIMITS.evaluationMs;
      const deadlineAt = Date.now() + childTimeoutMs - 500;

      $.ui.log(`${logPrefix} evaluator invoked`, { to: 'debug' });

      const request = buildActionRequest({
        sessionID,
        toolUseID: event.tool_use_id,
        cwd,
        toolName: event.tool,
        toolInput: event.input,
        agentID,
        delegatedText: agentID === null ? undefined : delegatedTasks.get(agentID),
        prompts,
      });

      const result = await $.process.run(
        [command, 'run', '--jev-only', '--evaluation-deadline', String(deadlineAt)],
        { timeoutMs: childTimeoutMs, stdin: JSON.stringify(request) },
      );

      if (result.exitCode !== 0 || result.isStdoutTruncated || next.signal.aborted) {
        let status = 'nonzero exit';

        if (next.signal.aborted) {
          status = 'cancelled';
        } else if (result.isStdoutTruncated) {
          status = 'truncated verdict';
        }

        $.ui.log(`${logPrefix} manual approval retained; ${status}`, { to: 'debug' });

        return decided;
      }

      const verdict = parseDecision(result.stdout);

      const message =
        verdict === null
          ? 'manual approval retained; no usable verdict; inspect action diagnostics'
          : `evaluator verdict ${verdict.decision}`;

      $.ui.log(`${logPrefix} ${message}`, { to: 'debug' });

      const notice = verdict === null ? parseNotice(result.stdout) : null;
      const text = notice === null ? null : formatNotice(notice);

      if (text !== null && text !== shownNotice) {
        shownNotice = text;

        $.ui.log(text, { to: 'transcript' });
      }

      return verdict ?? decided;
    } catch (error) {
      const status =
        error instanceof Error && /aborted: still running after \d+ms$/u.test(error.message)
          ? 'subprocess timeout'
          : 'subprocess failure';

      $.ui.log(`${logPrefix} manual approval retained; ${status}`, { to: 'debug' });

      return decided;
    }
  });
}
