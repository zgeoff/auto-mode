import { expect, onTestFinished, test } from 'bun:test';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadProcessState } from './load-process-state.ts';

async function setupTest() {
  const directory = await mkdtemp(join(tmpdir(), 'auto-mode-proc-'));

  onTestFinished(() => rm(directory, { recursive: true, force: true }));

  return { directory };
}

test('it reads the state and start time of a running process', async () => {
  const state = await loadProcessState(process.pid);

  expect(state).toStrictEqual({
    state: expect.not.toBeOneOf(['Z', 'X']),
    startTime: expect.toBeString(),
  });
});

test('it reads the state and start time of a process in uninterruptible sleep', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, '42'));

  await writeFile(
    join(ctx.directory, '42', 'stat'),
    '42 (sleep) D 41 41 41 0 -1 4194304 127 0 0 0 0 0 0 0 20 0 1 0 165670795 3227648 416\n',
  );

  const state = await loadProcessState(42, ctx.directory);

  expect(state).toStrictEqual({ state: 'D', startTime: '165670795' });
});

// The kernel hands out process IDs below pid_max, so that number never names a
// process.
test('it reads nothing for a process ID no process holds', async () => {
  const pidMax = await readFile('/proc/sys/kernel/pid_max', 'utf8');
  const state = await loadProcessState(Number(pidMax));

  expect(state).toBeNull();
});

test('it throws on a stat line without a start time', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, '42'));
  await writeFile(join(ctx.directory, '42', 'stat'), '42 (sleep) S 1\n');

  await expect(loadProcessState(42, ctx.directory)).rejects.toThrowWithMessage(
    Error,
    'unreadable process stat for 42',
  );
});

test('it rethrows a read failure other than a missing process', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, '42', 'stat'), { recursive: true });

  await expect(loadProcessState(42, ctx.directory)).rejects.toMatchObject({ code: 'EISDIR' });
});

test('it reads nothing for a process that exits while its stat file is read', async () => {
  const state = await loadProcessState(42, '/proc', () =>
    Promise.reject(
      Object.assign(new Error('ESRCH: no such process, read'), {
        errno: -3,
        code: 'ESRCH',
        syscall: 'read',
      }),
    ),
  );

  expect(state).toBeNull();
});
