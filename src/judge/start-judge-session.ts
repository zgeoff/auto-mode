import { tmpdir } from 'node:os';
import { query } from '@anthropic-ai/claude-agent-sdk';
import type {
  Query,
  SDKMessage,
  SDKResultMessage,
  SDKUserMessage,
} from '@anthropic-ai/claude-agent-sdk';
import { createBackgroundWork, ignoreRejection } from '@zgeoff/std';
import { match } from 'ts-pattern';
import * as z from 'zod';
import { resolveExecutable } from '../process/resolve-executable.ts';
import { startCappedProcess } from '../process/start-capped-process.ts';
import type { CappedProcess } from '../process/start-capped-process.ts';
import type { JudgeMessageReply, JudgeSession, JudgeTarget, ModelRequest } from './types.ts';

interface Turn {
  readonly result: SDKResultMessage;
  readonly fallbacks: number;
  readonly sessionFallback: boolean;
  readonly replyModel: string | null;
}

interface LiveProcess {
  readonly key: string;
  readonly send: (text: string) => Promise<Readonly<Turn>>;
  readonly stop: () => void;
  readonly closed: boolean;
  reviews: number;
  cleared: Promise<void>;
}

export function startJudgeSession(env: Readonly<Record<string, string | undefined>>): JudgeSession {
  let live: LiveProcess | null = null;
  let queue: Promise<void> = Promise.resolve();

  const stop = (): void => {
    live?.stop();
    live = null;
  };

  const runReview = async (
    target: Readonly<JudgeTarget>,
    request: Readonly<ModelRequest>,
    signal: Readonly<AbortSignal>,
  ): Promise<JudgeMessageReply> => {
    const key = JSON.stringify([target.model, target.endpoint, request.system]);

    if (live !== null && (live.key !== key || live.closed)) {
      stop();
    }

    if (signal.aborted) {
      throw new DOMException('Judge review aborted', 'AbortError');
    }

    live ??= startLiveProcess(target, request.system, key, env);

    const current = live;
    const warm = current.reviews > 0;

    const onAbort = (): void => {
      if (live === current) {
        stop();
      }
    };

    signal.addEventListener('abort', onAbort, { once: true });

    try {
      await current.cleared;

      const turn = await current.send(request.user);

      current.reviews += 1;

      // A refusal fallback swaps the session's model for every later turn.
      if (turn.sessionFallback) {
        stop();
      } else {
        current.cleared = sendClear(current.send, current.stop);
      }

      return buildReply(turn, target.model, warm);
    } catch (error) {
      if (signal.aborted) {
        throw new DOMException('Judge review aborted', 'AbortError');
      }

      throw error;
    } finally {
      signal.removeEventListener('abort', onAbort);
    }
  };

  return {
    review: async (target, request, signal) => {
      const previous = queue;
      const turn = Promise.withResolvers<void>();

      queue = turn.promise;

      try {
        await waitUnlessAborted(previous, signal);

        return await runReview(target, request, signal);
      } finally {
        // The next review waits for the one before this one too, which this one
        // may have stopped waiting for at its deadline.
        turn.resolve(previous);
      }
    },
    stop,
  };
}

// Closing the stream ends the read at once.
const READ_STOP_LIMIT_MS = 1000;

// Claude Code writes each reply as one stream-json line.
const MAX_LINE_BYTES = 1024 * 1024;

interface TurnWaiter {
  readonly resolve: (turn: Readonly<Turn>) => void;
  readonly reject: (error: Readonly<Error>) => void;
  fallbacks: number;
  sessionFallback: boolean;
  replyModel: string | null;
}

function startLiveProcess(
  target: Readonly<JudgeTarget>,
  system: string,
  key: string,
  env: Readonly<Record<string, string | undefined>>,
): LiveProcess {
  const input = makeInputChannel();
  const executable = resolveExecutable('claude', env['PATH']);
  let waiter: TurnWaiter | null = null;
  let closed = false;
  let child: CappedProcess | null = null;

  if (executable === null) {
    throw new Error('claude is not on the PATH');
  }

  const stream: Query = query({
    prompt: input.messages,
    options: {
      model: target.model,
      systemPrompt: system,
      tools: [],
      settingSources: [],
      strictMcpConfig: true,
      persistSession: false,
      thinking: { type: 'disabled' },
      pathToClaudeCodeExecutable: executable,
      cwd: tmpdir(),
      env: buildChildEnv(env, target),
      spawnClaudeCodeProcess: (spawned) => {
        child = startCappedProcess(spawned.command, spawned.args, {
          maxLineBytes: MAX_LINE_BYTES,
          cwd: spawned.cwd,
          env: spawned.env,
          signal: spawned.signal,
        });

        return child;
      },
    },
  });

  const reading = createBackgroundWork({
    onError: () => {
      stopProcess();
    },
  });

  const stopProcess = (): void => {
    if (closed) {
      return;
    }

    closed = true;

    input.close();
    stream.close();

    // The SDK signals the child only after a grace period on a timer it does not
    // keep alive, so a host that exits first leaves the child running.
    child?.kill('SIGTERM');
    waiter?.reject(new Error('the judge process closed'));
    waiter = null;

    ignoreRejection(reading.stop(READ_STOP_LIMIT_MS), 'stop never rejects');
  };

  const onMessage = (message: SDKMessage): void => {
    if (waiter === null) {
      return;
    }

    if (message.type === 'system' && message.subtype === 'model_refusal_fallback') {
      waiter.fallbacks += 1;
      waiter.sessionFallback ||= message.scope !== 'local';

      return;
    }

    // The result's model usage sums every call of the process, background calls
    // included, so the model of the turn's last assistant message names the writer.
    if (
      message.type === 'assistant' &&
      message.parent_tool_use_id === null &&
      message.error === undefined
    ) {
      waiter.replyModel = message.message.model;

      return;
    }

    if (message.type === 'result') {
      const done = waiter;

      waiter = null;

      done.resolve({
        result: message,
        fallbacks: done.fallbacks,
        sessionFallback: done.sessionFallback,
        replyModel: done.replyModel,
      });
    }
  };

  reading.run('read the judge replies', async () => {
    await readMessages(stream, onMessage);

    stopProcess();
  });

  return {
    key,
    reviews: 0,
    cleared: Promise.resolve(),
    get closed() {
      return closed;
    },
    stop: stopProcess,
    send: (text) =>
      new Promise<Turn>((resolve, reject) => {
        if (closed) {
          reject(new Error('the judge process closed'));

          return;
        }

        waiter = { resolve, reject, fallbacks: 0, sessionFallback: false, replyModel: null };

        input.push(text);
      }),
  };
}

interface InputReader {
  readonly shift: () => string | undefined;
  readonly isClosed: () => boolean;
  readonly waitForPush: () => Promise<void>;
}

function makeInputChannel(): {
  readonly messages: AsyncGenerator<SDKUserMessage>;
  readonly push: (text: string) => void;
  readonly close: () => void;
} {
  const pending: string[] = [];
  let wake: (() => void) | null = null;
  let closed = false;

  const emitWake = (): void => {
    const resume = wake;

    wake = null;
    resume?.();
  };

  const reader: InputReader = {
    shift: () => pending.shift(),
    isClosed: () => closed,
    waitForPush: () =>
      new Promise<void>((resolve) => {
        wake = resolve;
      }),
  };

  return {
    messages: readPending(reader),
    push: (text) => {
      pending.push(text);

      emitWake();
    },
    close: () => {
      closed = true;

      emitWake();
    },
  };
}

async function* readPending(reader: Readonly<InputReader>): AsyncGenerator<SDKUserMessage> {
  for (;;) {
    const next = reader.shift();

    if (next !== undefined) {
      yield {
        type: 'user',
        message: { role: 'user', content: next },
        parent_tool_use_id: null,
        session_id: '',
      };

      continue;
    }

    if (reader.isClosed()) {
      return;
    }

    await reader.waitForPush();
  }
}

const HOST_SETTINGS = new Set([
  'CLAUDE_CODE_USE_BEDROCK',
  'CLAUDE_CODE_USE_VERTEX',
  'CLAUDE_CODE_USE_FOUNDRY',
  'CLAUDE_CODE_MAX_OUTPUT_TOKENS',
]);

// Claude Code reads another provider's endpoint and key, and the output cap
// of the host's own session, from these variables.
function buildChildEnv(
  env: Readonly<Record<string, string | undefined>>,
  target: Readonly<JudgeTarget>,
): Record<string, string | undefined> {
  const kept = Object.fromEntries(
    Object.entries(env).filter(
      ([name]) => !name.startsWith('ANTHROPIC_') && !HOST_SETTINGS.has(name),
    ),
  );

  return match(target.endpoint)
    .with({ kind: 'login' }, () => kept)
    .with({ kind: 'api-key' }, (endpoint) => ({
      ...kept,
      ANTHROPIC_BASE_URL: endpoint.baseURL,
      ANTHROPIC_API_KEY: endpoint.apiKey,

      // Claude Code sends its background calls to the haiku alias, a model
      // another provider's API may not serve.
      ANTHROPIC_DEFAULT_HAIKU_MODEL: target.model,
      CLAUDE_CODE_MAX_OUTPUT_TOKENS: String(endpoint.maxTokens),
    }))
    .exhaustive();
}

async function readMessages(
  stream: Query,
  onMessage: (message: SDKMessage) => void,
): Promise<void> {
  for await (const message of stream) {
    onMessage(message);
  }
}

async function sendClear(
  send: (text: string) => Promise<Readonly<Turn>>,
  stop: () => void,
): Promise<void> {
  try {
    await send('/clear');
  } catch {
    stop();
  }
}

const MODEL_USAGE = z.record(z.string(), z.object({ outputTokens: z.number() }));
const RAW_MODEL_USAGE = z.record(z.string(), z.unknown());
const SAFETY_STOPS = z.object({ safety_stops: z.number() });

function buildReply(turn: Readonly<Turn>, requested: string, warm: boolean): JudgeMessageReply {
  const result = turn.result;

  if (result.subtype !== 'success' || result.is_error) {
    throw new Error(`the judge turn ended in ${result.subtype}`);
  }

  const usage = MODEL_USAGE.safeParse(result.modelUsage).data;
  const stops = SAFETY_STOPS.safeParse(result).data?.safety_stops;

  return {
    text: result.result,
    model: turn.replyModel ?? requested,
    safetyStops: stops ?? null,
    fallback: turn.fallbacks > 0 || isFallbackReply(usage, stops),
    warm,
    modelUsage: RAW_MODEL_USAGE.safeParse(result.modelUsage).data ?? null,
  };
}

// A model alias resolves to a canonical model ID in the usage, so a reply's model
// cannot show a fallback by name.
function isFallbackReply(
  usage: Readonly<z.output<typeof MODEL_USAGE>> | undefined,
  stops: number | undefined,
): boolean {
  if (stops !== undefined) {
    return stops > 0;
  }

  const entries = Object.values(usage ?? {});

  return (
    entries.some((entry) => entry.outputTokens === 0) &&
    entries.some((entry) => entry.outputTokens > 0)
  );
}

async function waitUnlessAborted(
  previous: Readonly<Promise<void>>,
  signal: Readonly<AbortSignal>,
): Promise<void> {
  const aborted = Promise.withResolvers<never>();

  const onAbort = (): void => {
    aborted.reject(new DOMException('Judge review aborted', 'AbortError'));
  };

  if (signal.aborted) {
    throw new DOMException('Judge review aborted', 'AbortError');
  }

  signal.addEventListener('abort', onAbort, { once: true });

  try {
    await Promise.race([previous, aborted.promise]);
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}
