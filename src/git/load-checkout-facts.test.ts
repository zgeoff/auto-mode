import { expect, mock, onTestFinished, test } from 'bun:test';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readGitEnv, runGit } from '@zgeoff/testing/git';
import { loadCheckoutFacts } from './load-checkout-facts.ts';
import { readCheckout } from './read-checkout.ts';

async function setupTest() {
  const created = await mkdtemp(join(tmpdir(), 'auto-mode-checkout-facts-'));

  onTestFinished(() => rm(created, { recursive: true, force: true }));

  return { directory: await realpath(created) };
}

test('it reads the checkout, its branches and its remotes from one walk', async () => {
  const ctx = await setupTest();

  const repo = join(ctx.directory, 'app');
  const worktree = join(repo, '.worktrees', 'feature');

  await runGit(ctx.directory, readGitEnv(ctx.directory), ['init', '-q', '-b', 'main', repo]);

  await runGit(ctx.directory, readGitEnv(ctx.directory), [
    '-C',
    repo,
    'remote',
    'add',
    'origin',
    'git@github.com:dev/app.git',
  ]);

  await runGit(ctx.directory, readGitEnv(ctx.directory), [
    '-C',
    repo,
    'commit',
    '-q',
    '--allow-empty',
    '-m',
    'init',
  ]);

  await runGit(ctx.directory, readGitEnv(ctx.directory), [
    '-C',
    repo,
    'worktree',
    'add',
    '-q',
    '-b',
    'feature',
    worktree,
  ]);

  await mkdir(join(repo, '.git', 'refs', 'remotes', 'origin'), { recursive: true });

  await writeFile(
    join(repo, '.git', 'refs', 'remotes', 'origin', 'HEAD'),
    'ref: refs/remotes/origin/main\n',
  );

  const find = mock(readCheckout);

  const facts = await loadCheckoutFacts(join(worktree, 'src', '..'), {}, { readCheckout: find });

  expect(facts).toStrictEqual({
    cwd: worktree,
    checkout: {
      worktree,
      gitDir: join(repo, '.git', 'worktrees', 'feature'),
      commonDir: join(repo, '.git'),
    },
    head: { branch: 'feature', defaultBranch: 'main' },
    remotes: [{ name: 'origin', url: 'git@github.com:dev/app.git' }],
  });

  expect(find).toHaveBeenCalledOnce();
});

test('it asks Git for the branches of a repository that keeps its refs in tables', async () => {
  const ctx = await setupTest();

  const env = readGitEnv(ctx.directory);
  const repo = join(ctx.directory, 'app');

  await runGit(ctx.directory, env, ['init', '-q', '-b', 'feature', '--ref-format=reftable', repo]);

  await runGit(ctx.directory, env, [
    '-C',
    repo,
    'symbolic-ref',
    'refs/remotes/origin/HEAD',
    'refs/remotes/origin/main',
  ]);

  const facts = await loadCheckoutFacts(repo, { PATH: process.env['PATH'] });

  expect(facts.head).toStrictEqual({ branch: 'feature', defaultBranch: 'main' });
});

test('it reads no branch from a detached head kept in tables', async () => {
  const ctx = await setupTest();

  const env = readGitEnv(ctx.directory);
  const repo = join(ctx.directory, 'app');

  await runGit(ctx.directory, env, ['init', '-q', '--ref-format=reftable', repo]);
  await runGit(ctx.directory, env, ['-C', repo, 'commit', '-q', '--allow-empty', '-m', 'init']);
  await runGit(ctx.directory, env, ['-C', repo, 'checkout', '-q', '--detach']);

  const facts = await loadCheckoutFacts(repo, { PATH: process.env['PATH'] });

  expect(facts.head).toStrictEqual({ branch: null, defaultBranch: null });
});

test('it reads no facts outside a checkout', async () => {
  const ctx = await setupTest();
  const facts = await loadCheckoutFacts(ctx.directory, {}, { stopDir: ctx.directory });

  expect(facts).toStrictEqual({ cwd: ctx.directory, checkout: null, head: null, remotes: [] });
});

test('it keeps the checkout and its remotes when HEAD cannot be read', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, '.git'));

  await writeFile(
    join(ctx.directory, '.git', 'config'),
    '[remote "origin"]\n\turl = https://x/y.git\n',
  );

  const facts = await loadCheckoutFacts(ctx.directory, {}, { stopDir: ctx.directory });

  expect(facts).toStrictEqual({
    cwd: ctx.directory,
    checkout: {
      worktree: ctx.directory,
      gitDir: join(ctx.directory, '.git'),
      commonDir: join(ctx.directory, '.git'),
    },
    head: null,
    remotes: [{ name: 'origin', url: 'https://x/y.git' }],
  });
});
