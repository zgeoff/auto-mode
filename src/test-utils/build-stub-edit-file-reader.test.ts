import { expect, onTestFinished, test } from 'bun:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { toSettledResult } from '@zgeoff/std';
import * as z from 'zod';
import { buildStubEditFileReader } from './build-stub-edit-file-reader.ts';

async function setupTest(): Promise<{ readonly directory: string }> {
  const directory = await mkdtemp(join(tmpdir(), 'stub-edit-file-reader-'));

  onTestFinished(() => rm(directory, { recursive: true, force: true }));

  return { directory };
}

test('it resolves a listed link to its target', async () => {
  const reader = buildStubEditFileReader({
    checkout: '/w/app',
    links: { '/w/app/link.ts': '/w/app/a.ts' },
  });

  const target = await reader.resolveEditTarget('/w/app/link.ts');

  expect(target).toBe('/w/app/a.ts');
});

test('it resolves a path that is no listed link to itself', async () => {
  const reader = buildStubEditFileReader({
    checkout: '/w/app',
    links: { '/w/app/link.ts': '/w/app/a.ts' },
  });

  const target = await reader.resolveEditTarget('/w/app/b.ts');

  expect(target).toBe('/w/app/b.ts');
});

test('it places every directory in the one checkout given', async () => {
  const reader = buildStubEditFileReader({ checkout: '/w/app' });

  const checkout = await reader.readCheckout('/elsewhere', {});

  expect(checkout).toStrictEqual({
    worktree: '/w/app',
    gitDir: '/w/app/.git',
    commonDir: '/w/app/.git',
  });
});

test('it places no directory in a checkout when none is given', async () => {
  const reader = buildStubEditFileReader({ checkout: null });

  const checkout = await reader.readCheckout('/w/app', {});

  expect(checkout).toBeNull();
});

test('it fails every checkout lookup with the checkout error given', async () => {
  const reader = buildStubEditFileReader({ checkout: '/w/app', checkoutError: 'git failed' });

  await expect(reader.readCheckout('/w/app', {})).rejects.toThrowWithMessage(Error, 'git failed');
});

test('it reads a listed file', async () => {
  const reader = buildStubEditFileReader({
    checkout: '/w/app',
    files: { '/w/app/a.ts': 'export const a = 1;\n' },
  });

  const content = await reader.readFile('/w/app/a.ts');

  expect(content).toBe('export const a = 1;\n');
});

test('it fails to read a file that is not listed as a read of a missing file fails', async () => {
  const ctx = await setupTest();

  const missing = join(ctx.directory, 'b.ts');

  const reader = buildStubEditFileReader({
    checkout: ctx.directory,
    files: { [join(ctx.directory, 'a.ts')]: 'export const a = 1;\n' },
  });

  const failure = await toSettledResult(readFile(missing, 'utf8'));

  const real = z
    .object({
      status: z.literal('rejected'),
      reason: z.object({
        message: z.string(),
        errno: z.number(),
        code: z.string(),
        syscall: z.string(),
        path: z.string(),
      }),
    })
    .parse(failure);

  await expect(reader.readFile(missing)).rejects.toMatchObject(real.reason);
});
