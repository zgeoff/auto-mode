import { expect, onTestFinished, spyOn, test } from 'bun:test';
import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import { startJudgeReader } from './start-judge-reader.ts';

function setupTest() {
  const logged = spyOn(console, 'error').mockImplementation(() => {});

  onTestFinished(() => {
    logged.mockRestore();
  });

  return { logged };
}

test('it reports a read that is still running at the stop limit once, however often it is stopped', async () => {
  const ctx = setupTest();

  const reader = startJudgeReader({
    messages: {
      [Symbol.asyncIterator]: () => ({
        next: () => Promise.withResolvers<IteratorResult<SDKMessage>>().promise,
      }),
    },
    onMessage: () => {},
    onEnd: () => {},
    clock: {
      schedule: (fire) => {
        fire();

        return () => {};
      },
    },
  });

  await Promise.all([reader.stop(), reader.stop()]);

  expect(ctx.logged.mock.calls).toStrictEqual([
    ['auto-mode: the judge session stopped with work unfinished', ['read the judge replies']],
  ]);
});

test.each([
  ['ends', () => Promise.resolve({ done: true as const, value: undefined })],
  ['fails', () => Promise.reject(new Error('the stream broke'))],
])('it runs the end callback and reports nothing when the stream %s', async (_outcome, next) => {
  const ctx = setupTest();
  const ended = Promise.withResolvers<void>();

  const reader = startJudgeReader({
    messages: { [Symbol.asyncIterator]: () => ({ next }) },
    onMessage: () => {},
    onEnd: ended.resolve,
  });

  await ended.promise;

  await reader.stop();

  expect(ctx.logged).not.toHaveBeenCalled();
});
