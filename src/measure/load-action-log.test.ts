import { expect, onTestFinished, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildMockActionLogRecord } from '../test-utils/factories/build-mock-action-log-record.ts';
import { loadActionLog } from './load-action-log.ts';

async function setupTest() {
  const directory = await mkdtemp(join(tmpdir(), 'action-log-'));

  onTestFinished(() => rm(directory, { recursive: true, force: true }));

  return { path: join(directory, 'actions.jsonl') };
}

test('it reads every version 3 record and hashes the bytes it read', async () => {
  const ctx = await setupTest();

  const started = buildMockActionLogRecord({
    status: 'started',
    verdict: null,
    decidingStage: null,
    denials: null,
  });

  const final = buildMockActionLogRecord({ invocationID: started.invocationID });
  const text = `${JSON.stringify(started)}\n${JSON.stringify(final)}\n`;

  await writeFile(ctx.path, text);

  const log = await loadActionLog(ctx.path, null);

  expect(log).toStrictEqual({
    logHash: createHash('sha256').update(text).digest('hex'),
    lines: 2,
    records: [started, final],
    skippedVersions: {},
    beforeSince: 0,
    tornLineCharacters: null,
    unreadableLines: 0,
  });
});

test('it reads a version 4 record the judge decided beside a version 3 record', async () => {
  const ctx = await setupTest();

  const earlier = buildMockActionLogRecord({ schemaVersion: 3 });

  const judged = buildMockActionLogRecord({
    schemaVersion: 4,
    decidingStage: 'judge',
    judge: { status: 'overturned', rule: 'Irreversible Deletion', tier: 'soft' },
  });

  await writeFile(ctx.path, `${JSON.stringify(earlier)}\n${JSON.stringify(judged)}\n`);

  const log = await loadActionLog(ctx.path, null);

  expect(log.records).toStrictEqual([earlier, judged]);
  expect(log.skippedVersions).toStrictEqual({});
});

test('it reads a version 5 record with its agent hash beside version 3 and 4 records without one', async () => {
  const ctx = await setupTest();

  const oldest = buildMockActionLogRecord({ schemaVersion: 3 });
  const earlier = buildMockActionLogRecord({ schemaVersion: 4, judge: null });

  const current = buildMockActionLogRecord({
    schemaVersion: 5,
    agentHash: '5945296ed529b81d',
    judge: null,
  });

  await writeFile(
    ctx.path,
    `${JSON.stringify(oldest)}\n${JSON.stringify(earlier)}\n${JSON.stringify(current)}\n`,
  );

  const log = await loadActionLog(ctx.path, null);

  expect(log.records).toStrictEqual([oldest, earlier, current]);
  expect(log.skippedVersions).toStrictEqual({});
});

test('it fails on a version 5 record without an agent hash, naming the field', async () => {
  const ctx = await setupTest();

  await writeFile(
    ctx.path,
    `${JSON.stringify(buildMockActionLogRecord({ schemaVersion: 5, judge: null }))}\n`,
  );

  await expect(loadActionLog(ctx.path, null)).rejects.toThrow(
    'Record 1 of the action log is not a valid version 5 record: agentHash.',
  );
});

test('it counts and skips the records of other schema versions', async () => {
  const ctx = await setupTest();

  const current = buildMockActionLogRecord();

  await writeFile(
    ctx.path,
    [
      JSON.stringify({ schemaVersion: 2, status: 'allow' }),
      JSON.stringify({ schemaVersion: 2, status: 'deny' }),
      JSON.stringify({ schemaVersion: 1, harness: 'claude' }),
      JSON.stringify({ status: 'allow' }),
      JSON.stringify(current),
      '',
    ].join('\n'),
  );

  const log = await loadActionLog(ctx.path, null);

  expect(log.records).toStrictEqual([current]);
  expect(log.skippedVersions).toStrictEqual({ '1': 1, '2': 2, none: 1 });
});

test('it counts a version that is not a whole number as other, without keeping its value', async () => {
  const ctx = await setupTest();

  await writeFile(
    ctx.path,
    `${JSON.stringify({ schemaVersion: 'private-version-canary' })}\n${JSON.stringify({ schemaVersion: { nested: 1 } })}\n`,
  );

  const log = await loadActionLog(ctx.path, null);

  expect(log.skippedVersions).toStrictEqual({ other: 2 });
});

test('it drops and reports a torn last line', async () => {
  const ctx = await setupTest();

  const record = buildMockActionLogRecord();

  await writeFile(ctx.path, `${JSON.stringify(record)}\n{"schemaVersion":3,"ti`);

  const log = await loadActionLog(ctx.path, null);

  expect(log.records).toStrictEqual([record]);
  expect(log.tornLineCharacters).toBe(22);
});

test('it leaves out the records written before the since time', async () => {
  const ctx = await setupTest();

  const before = buildMockActionLogRecord({ time: '2026-10-01T09:59:59.999Z' });
  const after = buildMockActionLogRecord({ time: '2026-10-01T10:00:00.000Z' });

  await writeFile(ctx.path, `${JSON.stringify(before)}\n${JSON.stringify(after)}\n`);

  const log = await loadActionLog(ctx.path, '2026-10-01T10:00:00.000Z');

  expect(log.records).toStrictEqual([after]);
  expect(log.beforeSince).toBe(1);
});

test('it counts and skips a torn append that the next record completed into a line that is not JSON', async () => {
  const ctx = await setupTest();

  const record = buildMockActionLogRecord();

  await writeFile(
    ctx.path,
    `{"schemaVersion":3,"ti${JSON.stringify(record)}\n${JSON.stringify(record)}\n`,
  );

  const log = await loadActionLog(ctx.path, null);

  expect(log.records).toStrictEqual([record]);
  expect(log.unreadableLines).toBe(1);
});

test('it fails on a version 3 record of the wrong shape, naming only the field', async () => {
  const ctx = await setupTest();

  await writeFile(
    ctx.path,
    `${JSON.stringify(buildMockActionLogRecord({ sessionHash: 'private-session-canary' }))}\n`,
  );

  await expect(loadActionLog(ctx.path, null)).rejects.toThrow(
    'Record 1 of the action log is not a valid version 3 record: sessionHash.',
  );
});

test('it fails on a version 4 record of the wrong shape, naming its version and the field', async () => {
  const ctx = await setupTest();

  await writeFile(
    ctx.path,
    `${JSON.stringify(buildMockActionLogRecord({ schemaVersion: 4, sessionHash: 'private-session-canary' }))}\n`,
  );

  await expect(loadActionLog(ctx.path, null)).rejects.toThrow(
    'Record 1 of the action log is not a valid version 4 record: sessionHash.',
  );
});

test('it fails on a version 3 record with an unknown field, without naming the field', async () => {
  const ctx = await setupTest();

  await writeFile(
    ctx.path,
    `${JSON.stringify({ ...buildMockActionLogRecord(), private_canary: 1 })}\n`,
  );

  await expect(loadActionLog(ctx.path, null)).rejects.toThrow(
    'Record 1 of the action log is not a valid version 3 record: an unknown field.',
  );
});
