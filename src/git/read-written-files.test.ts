import { expect, onTestFinished, test } from 'bun:test';
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readGitEnv, runGit } from '@zgeoff/testing/git';
import { buildMockRuntime } from '../test-utils/factories/build-mock-runtime.ts';
import type { WrittenFileStatus } from '../types.ts';
import { readCheckout } from './read-checkout.ts';
import { MAX_CHECKED_TARGETS, readWrittenFiles } from './read-written-files.ts';

async function setupTest() {
  const created = await mkdtemp(join(tmpdir(), 'auto-mode-written-files-'));

  onTestFinished(() => rm(created, { recursive: true, force: true }));

  const directory = await realpath(created);

  const gitEnv = readGitEnv(directory);
  const env = { PATH: process.env['PATH'], HOME: directory };

  const git = (repository: string, args: readonly string[]) =>
    runGit(directory, gitEnv, ['-C', repository, ...args]);

  const repository = join(directory, 'app');

  await runGit(directory, gitEnv, ['init', '-q', '-b', 'main', repository]);
  await mkdir(join(directory, 'plain'));
  await writeFile(join(repository, '.gitignore'), '.env\nbuild/\n');
  await writeFile(join(repository, 'notes.md'), 'notes');
  await git(repository, ['add', '.gitignore', 'notes.md']);

  return {
    directory,
    repository,
    git,
    read: (targets: readonly { written: string; path: string | null }[], overrides = {}) =>
      readWrittenFiles(targets, {
        env,
        readCheckout,
        deadline: { runtime: buildMockRuntime() },
        ...overrides,
      }),
  };
}

test('it reports a tracked file as tracked', async () => {
  const ctx = await setupTest();

  const path = join(ctx.repository, 'notes.md');

  const files = await ctx.read([{ written: 'notes.md', path }]);

  expect(files).toStrictEqual([{ path: 'notes.md', status: 'tracked' }]);
});

test('it reports a tracked file as tracked in a version 4 index', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.repository, 'src', 'deep'), { recursive: true });
  await writeFile(join(ctx.repository, 'src', 'deep', 'a.ts'), 'a');
  await writeFile(join(ctx.repository, 'src', 'deep', 'b.ts'), 'b');

  await ctx.git(ctx.repository, ['add', 'src']);
  await ctx.git(ctx.repository, ['update-index', '--index-version', '4']);

  const targets = ['notes.md', 'src/deep/b.ts', 'src/deep/c.ts'].map((written) => ({
    written,
    path: join(ctx.repository, written),
  }));

  const files = await ctx.read(targets);

  expect(files).toStrictEqual([
    { path: 'notes.md', status: 'tracked' },
    { path: 'src/deep/b.ts', status: 'tracked' },
    { path: 'src/deep/c.ts', status: 'untracked' },
  ]);
});

test('it reports an ignored file that Git does not track as untracked-ignored', async () => {
  const ctx = await setupTest();

  const path = join(ctx.repository, '.env');

  const files = await ctx.read([{ written: '.env', path }]);

  expect(files).toStrictEqual([{ path: '.env', status: 'untracked-ignored' }]);
});

test('it reports a file under an ignored folder as untracked-ignored', async () => {
  const ctx = await setupTest();

  const path = join(ctx.repository, 'build', 'out', 'key.txt');

  const files = await ctx.read([{ written: 'build/out/key.txt', path }]);

  expect(files).toStrictEqual([{ path: 'build/out/key.txt', status: 'untracked-ignored' }]);
});

test('it reports a file that is neither tracked nor ignored as untracked', async () => {
  const ctx = await setupTest();

  const path = join(ctx.repository, 'secrets.txt');

  const files = await ctx.read([{ written: 'secrets.txt', path }]);

  expect(files).toStrictEqual([{ path: 'secrets.txt', status: 'untracked' }]);
});

test('it reports a tracked file as tracked even when a rule ignores it', async () => {
  const ctx = await setupTest();

  await writeFile(join(ctx.repository, '.env'), 'x');

  await ctx.git(ctx.repository, ['add', '-f', '.env']);

  const path = join(ctx.repository, '.env');

  const files = await ctx.read([{ written: '.env', path }]);

  expect(files).toStrictEqual([{ path: '.env', status: 'tracked' }]);
});

test('it reports a file in a new repository with no index as untracked', async () => {
  const ctx = await setupTest();

  const fresh = join(ctx.directory, 'fresh');

  await runGit(ctx.directory, readGitEnv(ctx.directory), ['init', '-q', '-b', 'main', fresh]);

  const files = await ctx.read([{ written: '.env', path: join(fresh, '.env') }]);

  expect(files).toStrictEqual([{ path: '.env', status: 'untracked' }]);
});

test('it reports a file as unknown when the index cannot be read', async () => {
  const ctx = await setupTest();

  const notDirectory = join(ctx.directory, 'not-a-directory');

  await writeFile(notDirectory, 'x');

  const files = await ctx.read([{ written: 'a.txt', path: join(ctx.repository, 'a.txt') }], {
    readCheckout: () =>
      Promise.resolve({
        worktree: ctx.repository,
        gitDir: notDirectory,
        commonDir: notDirectory,
      }),
  });

  expect(files).toStrictEqual([{ path: 'a.txt', status: 'unknown' }]);
});

test('it reports a file under a sparse directory entry as unknown', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.repository, 'docs'));
  await writeFile(join(ctx.repository, 'docs', 'kept.md'), 'kept');

  await ctx.git(ctx.repository, ['add', 'docs/kept.md']);
  await ctx.git(ctx.repository, ['commit', '-q', '-m', 'add docs']);
  await ctx.git(ctx.repository, ['sparse-checkout', 'set', '--cone', '--sparse-index', 'other']);

  const files = await ctx.read([
    { written: 'docs/brand-new.txt', path: join(ctx.repository, 'docs', 'brand-new.txt') },
  ]);

  expect(files).toStrictEqual([{ path: 'docs/brand-new.txt', status: 'unknown' }]);
});

test('it reports a file outside every checkout as no-repository', async () => {
  const ctx = await setupTest();

  const path = join(ctx.directory, 'plain', 'sub', '.env');

  const files = await ctx.read([{ written: 'sub/.env', path }]);

  expect(files).toStrictEqual([{ path: 'sub/.env', status: 'no-repository' }]);
});

test('it reports a file in a linked worktree by that worktree', async () => {
  const ctx = await setupTest();

  const linked = join(ctx.directory, 'linked');

  await ctx.git(ctx.repository, [
    '-c',
    'user.name=t',
    '-c',
    'user.email=t@example.com',
    'commit',
    '-q',
    '-m',
    'one',
  ]);

  await ctx.git(ctx.repository, ['worktree', 'add', '-q', '-b', 'feature', linked]);

  const targets = ['notes.md', '.env'].map((written) => ({ written, path: join(linked, written) }));

  const files = await ctx.read(targets);

  expect(files).toStrictEqual([
    { path: 'notes.md', status: 'tracked' },
    { path: '.env', status: 'untracked-ignored' },
  ]);
});

test('it reports a path the shell expands as unknown', async () => {
  const ctx = await setupTest();
  const files = await ctx.read([{ written: '$TARGET', path: null }]);

  expect(files).toStrictEqual([{ path: '$TARGET', status: 'unknown' }]);
});

test('it reports every file as unknown when the environment overrides Git', async () => {
  const ctx = await setupTest();

  const path = join(ctx.repository, 'notes.md');

  const files = await readWrittenFiles([{ written: 'notes.md', path }], {
    env: { PATH: process.env['PATH'], GIT_DIR: join(ctx.repository, '.git') },
    readCheckout,
    deadline: { runtime: buildMockRuntime() },
  });

  expect(files).toStrictEqual([{ path: 'notes.md', status: 'unknown' }]);
});

test('it reports a file in a checkout whose Git entry cannot be read as unknown', async () => {
  const ctx = await setupTest();

  const broken = join(ctx.directory, 'plain', 'broken');

  await mkdir(broken);
  await writeFile(join(broken, '.git'), 'not a gitdir line');

  const files = await ctx.read([{ written: '.env', path: join(broken, '.env') }]);

  expect(files).toStrictEqual([{ path: '.env', status: 'unknown' }]);
});

test('it reports an untracked file as unknown when Git does not answer', async () => {
  const ctx = await setupTest();

  const files = await ctx.read(
    [
      { written: 'notes.md', path: join(ctx.repository, 'notes.md') },
      { written: '.env', path: join(ctx.repository, '.env') },
    ],
    { gitCommand: ['/bin/sh', '-c', 'exit 128', 'git'] },
  );

  expect(files).toStrictEqual([
    { path: 'notes.md', status: 'tracked' },
    { path: '.env', status: 'unknown' },
  ]);
});

test('it reports an untracked file as unknown when the Git command is missing', async () => {
  const ctx = await setupTest();

  const files = await ctx.read([{ written: '.env', path: join(ctx.repository, '.env') }], {
    gitCommand: [join(ctx.directory, 'no-such-git')],
  });

  expect(files).toStrictEqual([{ path: '.env', status: 'unknown' }]);
});

test('it reports every file beyond the checked limit as unknown', async () => {
  const ctx = await setupTest();

  const targets = Array.from({ length: MAX_CHECKED_TARGETS + 2 }, (_item, index) => ({
    written: `f${String(index)}.txt`,
    path: join(ctx.directory, 'plain', `f${String(index)}.txt`),
  }));

  const files = await ctx.read(targets);

  expect(files.map((file) => file.status)).toStrictEqual([
    ...Array.from({ length: MAX_CHECKED_TARGETS }, (): WrittenFileStatus => 'no-repository'),
    'unknown',
    'unknown',
  ]);
});

test('it lists a file the action names twice once', async () => {
  const ctx = await setupTest();

  const path = join(ctx.directory, 'plain', 'a.txt');

  const files = await ctx.read([
    { written: 'a.txt', path },
    { written: 'a.txt', path },
  ]);

  expect(files).toStrictEqual([{ path: 'a.txt', status: 'no-repository' }]);
});

test('it reports two targets with the same text and different paths each by its own path', async () => {
  const ctx = await setupTest();

  const files = await ctx.read([
    { written: '.env', path: join(ctx.repository, '.env') },
    { written: '.env', path: join(ctx.directory, 'plain', '.env') },
  ]);

  expect(files).toStrictEqual([
    { path: '.env', status: 'untracked-ignored' },
    { path: '.env', status: 'no-repository' },
  ]);
});

test('it reports a path through a link by the file the write lands on', async () => {
  const ctx = await setupTest();

  await symlink(ctx.repository, join(ctx.directory, 'plain', 'app-link'));

  const files = await ctx.read([
    { written: 'app-link/notes.md', path: join(ctx.directory, 'plain', 'app-link', 'notes.md') },
    { written: 'app-link/new/.env', path: join(ctx.directory, 'plain', 'app-link', 'new', '.env') },
  ]);

  expect(files).toStrictEqual([
    { path: 'app-link/notes.md', status: 'tracked' },
    { path: 'app-link/new/.env', status: 'untracked-ignored' },
  ]);
});

test('it reports a file that is a link to a tracked file as tracked', async () => {
  const ctx = await setupTest();

  await symlink(join(ctx.repository, 'notes.md'), join(ctx.directory, 'plain', 'key.txt'));

  const files = await ctx.read([
    { written: 'key.txt', path: join(ctx.directory, 'plain', 'key.txt') },
  ]);

  expect(files).toStrictEqual([{ path: 'key.txt', status: 'tracked' }]);
});

test('it reports a link that leads nowhere as unknown', async () => {
  const ctx = await setupTest();

  await symlink(join(ctx.directory, 'missing', 'x'), join(ctx.directory, 'plain', 'dangling'));

  const files = await ctx.read([
    { written: 'dangling', path: join(ctx.directory, 'plain', 'dangling') },
  ]);

  expect(files).toStrictEqual([{ path: 'dangling', status: 'unknown' }]);
});

test('it reports an untracked file as unknown when the deadline has passed', async () => {
  const ctx = await setupTest();

  const files = await ctx.read(
    [
      { written: 'notes.md', path: join(ctx.repository, 'notes.md') },
      { written: '.env', path: join(ctx.repository, '.env') },
    ],
    { deadline: { runtime: buildMockRuntime(), deadlineAt: Date.now() - 1 } },
  );

  expect(files).toStrictEqual([
    { path: 'notes.md', status: 'tracked' },
    { path: '.env', status: 'unknown' },
  ]);
});

test('it lists every target beyond the checked limit', async () => {
  const ctx = await setupTest();

  const targets = Array.from({ length: 40 }, (_item, index) => ({
    written: `f${String(index)}.txt`,
    path: join(ctx.directory, 'plain', `f${String(index)}.txt`),
  }));

  const files = await ctx.read(targets);

  expect(files).toHaveLength(40);
});
