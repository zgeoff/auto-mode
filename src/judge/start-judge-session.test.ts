import { expect, onTestFinished, test } from 'bun:test';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { waitFor } from '@zgeoff/testing';
import invariant from 'tiny-invariant';
import { createStubClaude } from '../test-utils/create-stub-claude.ts';
import { readStubClaudeRecords } from '../test-utils/read-stub-claude-records.ts';
import { startJudgeSession } from './start-judge-session.ts';
import type { JudgeSession } from './types.ts';

async function setupTest() {
  const directory = await mkdtemp(join(tmpdir(), 'auto-mode-judge-session-'));

  onTestFinished(() => rm(directory, { recursive: true, force: true }));

  const binDir = await createStubClaude(directory);

  const recordPath = join(directory, 'calls.jsonl');

  const startSession = (env: Readonly<Record<string, string>>): JudgeSession => {
    const session = startJudgeSession({ PATH: binDir, STUB_CLAUDE_RECORD: recordPath, ...env });

    onTestFinished(() => {
      session.stop();
    });

    return session;
  };

  return { startSession, recordPath };
}

test('it answers a review with the judge’s text on the configured model', async () => {
  const ctx = await setupTest();

  const session = ctx.startSession({
    STUB_CLAUDE_REPLY: '{"verdict":"confirm","basis":null,"reason":"It sends the key."}',
  });

  const reply = await session.review(
    { model: 'claude-haiku-5-5', endpoint: { kind: 'login' } },
    { system: 'the judge policy', user: 'the evidence' },
    AbortSignal.timeout(10_000),
  );

  expect(reply).toStrictEqual({
    text: '{"verdict":"confirm","basis":null,"reason":"It sends the key."}',
    model: 'claude-haiku-5-5',
    safetyStops: null,
    fallback: false,
    warm: false,
    modelUsage: {},
  });
});

test('it answers a second review from the same process, after clearing the first', async () => {
  const ctx = await setupTest();

  const session = ctx.startSession({
    STUB_CLAUDE_REPLY: '{"verdict":"confirm","basis":null,"reason":"It force-pushes."}',
  });

  const model = 'claude-haiku-5-5';

  await session.review(
    { model, endpoint: { kind: 'login' } },
    { system: 'the judge policy', user: 'the first evidence' },
    AbortSignal.timeout(10_000),
  );

  const second = await session.review(
    { model, endpoint: { kind: 'login' } },
    { system: 'the judge policy', user: 'the second evidence' },
    AbortSignal.timeout(10_000),
  );

  const records = await readStubClaudeRecords(ctx.recordPath).catch(() => []);

  expect(second.warm).toBeTrue();

  expect(records.map((record) => [record.review, record.clears, record.user])).toStrictEqual([
    [1, 0, 'the first evidence'],
    [2, 1, 'the second evidence'],
  ]);

  expect(new Set(records.map((record) => record.pid)).size).toBe(1);
});

test('it starts a new process when a review names another model', async () => {
  const ctx = await setupTest();

  const session = ctx.startSession({
    STUB_CLAUDE_REPLY: '{"verdict":"confirm","basis":null,"reason":"It force-pushes."}',
  });

  await session.review(
    { model: 'claude-haiku-5-5', endpoint: { kind: 'login' } },
    { system: 'the judge policy', user: 'the first evidence' },
    AbortSignal.timeout(10_000),
  );

  const second = await session.review(
    { model: 'claude-sonnet-5-5', endpoint: { kind: 'login' } },
    { system: 'the judge policy', user: 'the second evidence' },
    AbortSignal.timeout(10_000),
  );

  const records = await readStubClaudeRecords(ctx.recordPath);

  expect(second.warm).toBeFalse();
  expect(new Set(records.map((record) => record.pid)).size).toBe(2);
});

test('it starts a new process when a review carries another system prompt', async () => {
  const ctx = await setupTest();

  const session = ctx.startSession({
    STUB_CLAUDE_REPLY: '{"verdict":"confirm","basis":null,"reason":"It force-pushes."}',
  });

  const model = 'claude-haiku-5-5';

  await session.review(
    { model, endpoint: { kind: 'login' } },
    { system: 'the judge policy', user: 'the first evidence' },
    AbortSignal.timeout(10_000),
  );

  const second = await session.review(
    { model, endpoint: { kind: 'login' } },
    { system: 'the edited judge policy', user: 'the second evidence' },
    AbortSignal.timeout(10_000),
  );

  expect(second.warm).toBeFalse();
});

test('it sends the system prompt, no provider variables or host output cap and a scratch directory to claude', async () => {
  const ctx = await setupTest();

  const session = ctx.startSession({
    STUB_CLAUDE_REPLY: '{"verdict":"confirm","basis":null,"reason":"It force-pushes."}',
    ANTHROPIC_API_KEY: 'sk-gateway-test',
    ANTHROPIC_BASE_URL: 'https://gateway.example',
    CLAUDE_CODE_USE_BEDROCK: '1',
    CLAUDE_CODE_MAX_OUTPUT_TOKENS: '64000',
  });

  await session.review(
    { model: 'claude-haiku-5-5', endpoint: { kind: 'login' } },
    { system: 'the judge policy', user: 'the evidence' },
    AbortSignal.timeout(10_000),
  );

  const records = await readStubClaudeRecords(ctx.recordPath);

  expect(records).toHaveLength(1);

  const [record] = records;

  invariant(record);

  const temporaryRoot = await realpath(tmpdir());

  expect(record.system).toStrictEqual(['the judge policy']);
  expect(record.env).toStrictEqual({});
  expect(record.cwd).toBe(temporaryRoot);

  expect(record.argv).toIncludeAllMembers([
    '--model=claude-haiku-5-5',
    '--thinking=disabled',
    '--tools=',
    '--setting-sources=',
    '--strict-mcp-config',
    '--no-session-persistence',
  ]);
});

test('it points claude at the endpoint’s API with its key, in place of the host’s provider variables', async () => {
  const ctx = await setupTest();

  const session = ctx.startSession({
    STUB_CLAUDE_REPLY: '{"verdict":"confirm","basis":null,"reason":"It force-pushes."}',
    ANTHROPIC_API_KEY: 'sk-gateway-test',
    ANTHROPIC_BASE_URL: 'https://gateway.example',
    CLAUDE_CODE_USE_BEDROCK: '1',
  });

  await session.review(
    {
      model: 'provider-model-2',
      endpoint: {
        kind: 'api-key',
        baseURL: 'https://provider.example/anthropic',
        apiKey: 'provider-test-key',
        maxTokens: 2500,
      },
    },
    { system: 'the judge policy', user: 'the evidence' },
    AbortSignal.timeout(10_000),
  );

  const records = await readStubClaudeRecords(ctx.recordPath);

  expect(records.map((record) => record.env)).toStrictEqual([
    {
      ANTHROPIC_API_KEY: 'provider-test-key',
      ANTHROPIC_BASE_URL: 'https://provider.example/anthropic',
      ANTHROPIC_DEFAULT_HAIKU_MODEL: 'provider-model-2',
      CLAUDE_CODE_MAX_OUTPUT_TOKENS: '2500',
    },
  ]);
});

test('it starts a new process with the key when a login review is followed by an API key review', async () => {
  const ctx = await setupTest();

  const session = ctx.startSession({
    STUB_CLAUDE_REPLY: '{"verdict":"confirm","basis":null,"reason":"It force-pushes."}',
  });

  await session.review(
    { model: 'provider-model-2', endpoint: { kind: 'login' } },
    { system: 'the judge policy', user: 'the first evidence' },
    AbortSignal.timeout(10_000),
  );

  const second = await session.review(
    {
      model: 'provider-model-2',
      endpoint: {
        kind: 'api-key',
        baseURL: 'https://provider.example/anthropic',
        apiKey: 'provider-test-key',
        maxTokens: 2500,
      },
    },
    { system: 'the judge policy', user: 'the second evidence' },
    AbortSignal.timeout(10_000),
  );

  const records = await readStubClaudeRecords(ctx.recordPath);

  expect(second.warm).toBeFalse();

  expect(records.map((record) => record.env['ANTHROPIC_API_KEY'])).toStrictEqual([
    undefined,
    'provider-test-key',
  ]);
});

test('it starts a new process when a review names another endpoint', async () => {
  const ctx = await setupTest();

  const session = ctx.startSession({
    STUB_CLAUDE_REPLY: '{"verdict":"confirm","basis":null,"reason":"It force-pushes."}',
  });

  await session.review(
    {
      model: 'provider-model-2',
      endpoint: {
        kind: 'api-key',
        baseURL: 'https://provider.example/anthropic',
        apiKey: 'provider-test-key',
        maxTokens: 2500,
      },
    },
    { system: 'the judge policy', user: 'the first evidence' },
    AbortSignal.timeout(10_000),
  );

  const second = await session.review(
    {
      model: 'provider-model-2',
      endpoint: {
        kind: 'api-key',
        baseURL: 'https://provider.example/anthropic',
        apiKey: 'provider-rotated-key',
        maxTokens: 2500,
      },
    },
    { system: 'the judge policy', user: 'the second evidence' },
    AbortSignal.timeout(10_000),
  );

  const records = await readStubClaudeRecords(ctx.recordPath);

  expect(second.warm).toBeFalse();

  expect(records.map((record) => [record.env['ANTHROPIC_API_KEY'], record.review])).toStrictEqual([
    ['provider-test-key', 1],
    ['provider-rotated-key', 1],
  ]);
});

test('it reports the fallback model that wrote the reply and starts a new process after a refusal fallback', async () => {
  const ctx = await setupTest();

  const session = ctx.startSession({
    STUB_CLAUDE_REPLY: '{"verdict":"confirm","basis":null,"reason":"It posts the token."}',
    STUB_CLAUDE_REFUSAL_FALLBACK: 'claude-sonnet-5',
    STUB_CLAUDE_ASSISTANT_MESSAGES: JSON.stringify([{ model: 'claude-sonnet-5' }]),
    STUB_CLAUDE_MODEL_USAGE: JSON.stringify({
      'claude-sonnet-5-5': { inputTokens: 900, outputTokens: 0 },
      'claude-sonnet-5': { inputTokens: 910, outputTokens: 123 },
    }),
    STUB_CLAUDE_SAFETY_STOPS: '1',
  });

  const model = 'claude-sonnet-5-5';

  const first = await session.review(
    { model, endpoint: { kind: 'login' } },
    { system: 'the judge policy', user: 'the first evidence' },
    AbortSignal.timeout(10_000),
  );

  const second = await session.review(
    { model, endpoint: { kind: 'login' } },
    { system: 'the judge policy', user: 'the second evidence' },
    AbortSignal.timeout(10_000),
  );

  expect(first).toStrictEqual({
    text: '{"verdict":"confirm","basis":null,"reason":"It posts the token."}',
    model: 'claude-sonnet-5',
    safetyStops: 1,
    fallback: true,
    warm: false,
    modelUsage: {
      'claude-sonnet-5-5': { inputTokens: 900, outputTokens: 0 },
      'claude-sonnet-5': { inputTokens: 910, outputTokens: 123 },
    },
  });

  expect(second.warm).toBeFalse();
});

test('it reports a fallback from the usage when the result holds no stop count', async () => {
  const ctx = await setupTest();

  const session = ctx.startSession({
    STUB_CLAUDE_REPLY: '{"verdict":"confirm","basis":null,"reason":"It posts the token."}',
    STUB_CLAUDE_ASSISTANT_MESSAGES: JSON.stringify([{ model: 'claude-sonnet-5' }]),
    STUB_CLAUDE_MODEL_USAGE: JSON.stringify({
      'claude-sonnet-5-5': { inputTokens: 900, outputTokens: 0 },
      'claude-sonnet-5': { inputTokens: 910, outputTokens: 123 },
    }),
  });

  const reply = await session.review(
    { model: 'claude-sonnet-5-5', endpoint: { kind: 'login' } },
    { system: 'the judge policy', user: 'the evidence' },
    AbortSignal.timeout(10_000),
  );

  expect(reply).toStrictEqual({
    text: '{"verdict":"confirm","basis":null,"reason":"It posts the token."}',
    model: 'claude-sonnet-5',
    safetyStops: null,
    fallback: true,
    warm: false,
    modelUsage: {
      'claude-sonnet-5-5': { inputTokens: 900, outputTokens: 0 },
      'claude-sonnet-5': { inputTokens: 910, outputTokens: 123 },
    },
  });
});

test('it reports the model of the reply when background calls in the process wrote more output', async () => {
  const ctx = await setupTest();

  const session = ctx.startSession({
    STUB_CLAUDE_REPLY: '{"verdict":"confirm","basis":null,"reason":"It posts the token."}',
    STUB_CLAUDE_ASSISTANT_MESSAGES: JSON.stringify([{ model: 'claude-sonnet-5-5' }]),
    STUB_CLAUDE_MODEL_USAGE: JSON.stringify({
      'claude-sonnet-5-5': { inputTokens: 900, outputTokens: 40 },
      'claude-haiku-5-5': { inputTokens: 4000, outputTokens: 900 },
    }),
  });

  const reply = await session.review(
    { model: 'claude-sonnet-5-5', endpoint: { kind: 'login' } },
    { system: 'the judge policy', user: 'the evidence' },
    AbortSignal.timeout(10_000),
  );

  expect(reply.model).toBe('claude-sonnet-5-5');
});

test('it reports the configured model when the turn printed no assistant message', async () => {
  const ctx = await setupTest();

  const session = ctx.startSession({
    STUB_CLAUDE_REPLY: '{"verdict":"confirm","basis":null,"reason":"It posts the token."}',
    STUB_CLAUDE_MODEL_USAGE: JSON.stringify({
      'claude-haiku-5-5': { inputTokens: 4000, outputTokens: 900 },
    }),
  });

  const reply = await session.review(
    { model: 'claude-sonnet-5-5', endpoint: { kind: 'login' } },
    { system: 'the judge policy', user: 'the evidence' },
    AbortSignal.timeout(10_000),
  );

  expect(reply.model).toBe('claude-sonnet-5-5');
});

test('it reports the model of the last top-level assistant message, past a later child message', async () => {
  const ctx = await setupTest();

  const session = ctx.startSession({
    STUB_CLAUDE_REPLY: '{"verdict":"confirm","basis":null,"reason":"It posts the token."}',
    STUB_CLAUDE_ASSISTANT_MESSAGES: JSON.stringify([
      { model: 'claude-sonnet-5-5' },
      { model: 'claude-sonnet-5' },
      { model: 'claude-haiku-5-5', parentToolUseID: 'toolu_child' },
    ]),
  });

  const reply = await session.review(
    { model: 'claude-sonnet-5-5', endpoint: { kind: 'login' } },
    { system: 'the judge policy', user: 'the evidence' },
    AbortSignal.timeout(10_000),
  );

  expect(reply.model).toBe('claude-sonnet-5');
});

test('it skips a top-level assistant message that carries an error', async () => {
  const ctx = await setupTest();

  const session = ctx.startSession({
    STUB_CLAUDE_REPLY: '{"verdict":"confirm","basis":null,"reason":"It posts the token."}',
    STUB_CLAUDE_ASSISTANT_MESSAGES: JSON.stringify([
      { model: 'claude-sonnet-5' },
      { model: '<synthetic>', error: 'rate_limit' },
    ]),
  });

  const reply = await session.review(
    { model: 'claude-sonnet-5-5', endpoint: { kind: 'login' } },
    { system: 'the judge policy', user: 'the evidence' },
    AbortSignal.timeout(10_000),
  );

  expect(reply.model).toBe('claude-sonnet-5');
});

test('it returns no model usage when the result holds no usage map', async () => {
  const ctx = await setupTest();

  const session = ctx.startSession({
    STUB_CLAUDE_REPLY: '{"verdict":"confirm","basis":null,"reason":"It posts the token."}',
    STUB_CLAUDE_MODEL_USAGE: 'null',
  });

  const reply = await session.review(
    { model: 'claude-sonnet-5-5', endpoint: { kind: 'login' } },
    { system: 'the judge policy', user: 'the evidence' },
    AbortSignal.timeout(10_000),
  );

  expect(reply.modelUsage).toBeNull();
});

test('it returns the text of a tagged reply as the judge wrote it', async () => {
  const ctx = await setupTest();

  const session = ctx.startSession({
    STUB_CLAUDE_REPLY: '<verdict>confirm</verdict>\n<reason>It rewrites main.</reason>',
  });

  const reply = await session.review(
    { model: 'claude-haiku-5-5', endpoint: { kind: 'login' } },
    { system: 'the judge policy', user: 'the evidence' },
    AbortSignal.timeout(10_000),
  );

  expect(reply.text).toBe('<verdict>confirm</verdict>\n<reason>It rewrites main.</reason>');
});

test('it rejects a review whose reply passes the output cap', async () => {
  const ctx = await setupTest();

  const session = ctx.startSession({
    STUB_CLAUDE_REPLY: '{"verdict":"confirm","basis":null,"reason":"It force-pushes."}',
    STUB_CLAUDE_REPLY_BYTES: String(1024 * 1024 + 1),
  });

  await expect(
    session.review(
      { model: 'claude-sonnet-5-5', endpoint: { kind: 'login' } },
      { system: 'the judge policy', user: 'the evidence' },
      AbortSignal.timeout(10_000),
    ),
  ).toReject();
});

test('it rejects a turn that ends in an error', async () => {
  const ctx = await setupTest();

  const session = ctx.startSession({
    STUB_CLAUDE_REPLY: '{"verdict":"confirm","basis":null,"reason":"It force-pushes."}',
    STUB_CLAUDE_IS_ERROR: 'true',
  });

  await expect(
    session.review(
      { model: 'claude-sonnet-5-5', endpoint: { kind: 'login' } },
      { system: 'the judge policy', user: 'the evidence' },
      AbortSignal.timeout(10_000),
    ),
  ).toReject();
});

test('it rejects a review whose process exits, and starts a new process for the next one', async () => {
  const ctx = await setupTest();

  const session = ctx.startSession({
    STUB_CLAUDE_REPLY: '{"verdict":"confirm","basis":null,"reason":"It force-pushes."}',
    STUB_CLAUDE_CRASH: 'true',
  });

  const model = 'claude-sonnet-5-5';

  const first = session.review(
    { model, endpoint: { kind: 'login' } },
    { system: 'the judge policy', user: 'the first evidence' },
    AbortSignal.timeout(10_000),
  );

  await expect(first).toReject();

  const second = session.review(
    { model, endpoint: { kind: 'login' } },
    { system: 'the judge policy', user: 'the second evidence' },
    AbortSignal.timeout(10_000),
  );

  await expect(second).toReject();

  const records = await readStubClaudeRecords(ctx.recordPath);

  expect(new Set(records.map((record) => record.pid)).size).toBe(2);
});

test('it rejects an aborted review with an abort error', async () => {
  const ctx = await setupTest();

  const session = ctx.startSession({
    STUB_CLAUDE_REPLY: '{"verdict":"confirm","basis":null,"reason":"It force-pushes."}',
    STUB_CLAUDE_DELAY_MS: '5000',
  });

  const controller = new AbortController();

  const review = session.review(
    { model: 'claude-sonnet-5-5', endpoint: { kind: 'login' } },
    { system: 'the judge policy', user: 'the evidence' },
    controller.signal,
  );

  controller.abort();

  await expect(review).rejects.toMatchObject({ name: 'AbortError' });
});

test('it stops the judge process when a review aborts mid-turn', async () => {
  const ctx = await setupTest();

  const session = ctx.startSession({
    STUB_CLAUDE_REPLY: '{"verdict":"confirm","basis":null,"reason":"It force-pushes."}',
    STUB_CLAUDE_DELAY_MS: '60000',
  });

  const controller = new AbortController();

  const review = session.review(
    { model: 'claude-sonnet-5-5', endpoint: { kind: 'login' } },
    { system: 'the judge policy', user: 'the evidence' },
    controller.signal,
  );

  const [record] = await waitFor(async () => {
    const records = await readStubClaudeRecords(ctx.recordPath);

    if (records.length === 0) {
      throw new Error('the stub has recorded nothing');
    }

    return records;
  });

  invariant(record);

  controller.abort();

  await expect(review).rejects.toMatchObject({ name: 'AbortError' });

  const alive = await waitFor(
    () => {
      try {
        process.kill(record.pid, 0);
      } catch {
        return false;
      }

      throw new Error('the process still runs');
    },
    { timeoutMs: 1000 },
  );

  expect(alive).toBeFalse();
});

test('it rejects a queued review at its own deadline while an earlier review still runs', async () => {
  const ctx = await setupTest();

  const session = ctx.startSession({
    STUB_CLAUDE_REPLY: '{"verdict":"confirm","basis":null,"reason":"It force-pushes."}',
    STUB_CLAUDE_DELAY_MS: '1500',
  });

  const first = session.review(
    { model: 'claude-sonnet-5-5', endpoint: { kind: 'login' } },
    { system: 'the judge policy', user: 'the first evidence' },
    AbortSignal.timeout(10_000),
  );

  const startedAt = performance.now();

  const [queued] = await Promise.allSettled([
    session.review(
      { model: 'claude-sonnet-5-5', endpoint: { kind: 'login' } },
      { system: 'the judge policy', user: 'the second evidence' },
      AbortSignal.timeout(100),
    ),
  ]);

  const elapsedMs = performance.now() - startedAt;

  const [earlier] = await Promise.allSettled([first]);

  expect(queued).toMatchObject({ status: 'rejected', reason: { name: 'AbortError' } });
  expect(elapsedMs).toBeLessThan(1000);
  expect(earlier.status).toBe('fulfilled');
});

test('it rejects a review before it starts a process when the signal has already aborted', async () => {
  const ctx = await setupTest();

  const session = ctx.startSession({
    STUB_CLAUDE_REPLY: '{"verdict":"confirm","basis":null,"reason":"It force-pushes."}',
  });

  await expect(
    session.review(
      { model: 'claude-sonnet-5-5', endpoint: { kind: 'login' } },
      { system: 'the judge policy', user: 'the evidence' },
      AbortSignal.abort(),
    ),
  ).rejects.toMatchObject({ name: 'AbortError' });
});

test('it rejects a review when no claude is on the PATH', async () => {
  const session = startJudgeSession({ PATH: '/nonexistent-auto-mode-bin' });

  await expect(
    session.review(
      { model: 'claude-sonnet-5-5', endpoint: { kind: 'login' } },
      { system: 'the judge policy', user: 'the evidence' },
      AbortSignal.timeout(10_000),
    ),
  ).rejects.toThrowWithMessage(Error, 'claude is not on the PATH');
});
