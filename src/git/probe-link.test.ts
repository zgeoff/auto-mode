import { expect, onTestFinished, test } from 'bun:test';
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { probeLink } from './probe-link.ts';

async function setupTest() {
  const directory = await mkdtemp(join(tmpdir(), 'auto-mode-probe-link-'));

  onTestFinished(() => rm(directory, { recursive: true, force: true }));

  await writeFile(join(directory, 'notes.txt'), 'text\n');
  await symlink(join(directory, 'gone'), join(directory, 'link'));

  return { directory };
}

test.each([
  ['link', true],
  ['notes.txt', false],
  ['missing', false],
  ['notes.txt/child', false],
])('it tells whether %s is a link', async (name, expected) => {
  const ctx = await setupTest();
  const isLink = await probeLink(join(ctx.directory, name));

  expect(isLink).toBe(expected);
});

test('it throws for a path it cannot read', async () => {
  const ctx = await setupTest();

  const path = join(ctx.directory, 'a'.repeat(300));

  await expect(probeLink(path)).rejects.toThrow();
});
