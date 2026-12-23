import { expect, onTestFinished, test } from 'bun:test';
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readGitEnv, runGit } from '@zgeoff/testing/git';
import { buildMockActionRequest } from '../test-utils/factories/build-mock-action-request.ts';
import { buildMockRuntime } from '../test-utils/factories/build-mock-runtime.ts';
import { tryClassifyLocally } from './try-classify-locally.ts';

async function setupTest() {
  const created = await mkdtemp(join(tmpdir(), 'auto-mode-classify-locally-'));

  onTestFinished(() => rm(created, { recursive: true, force: true }));

  const directory = await realpath(created);

  const repository = join(directory, 'app');
  const gitEnv = readGitEnv(directory);

  await runGit(directory, gitEnv, ['init', '-q', '-b', 'main', repository]);

  return {
    directory,
    repository,
    git: (args: readonly string[]) => runGit(directory, gitEnv, ['-C', repository, ...args]),
    writeFiles: async (paths: readonly string[]) => {
      for (const path of paths) {
        await mkdir(join(directory, path, '..'), { recursive: true });
        await writeFile(join(directory, path), 'text\n');
      }
    },
    classify: (command: string, cwd: string, env = {}) =>
      tryClassifyLocally(
        buildMockActionRequest({ toolName: 'Bash', cwd, toolInput: { command } }),
        {
          runtime: buildMockRuntime({
            env: { PATH: process.env['PATH'], ...env },
            home: directory,
          }),
        },
      ),
  };
}

test.each([
  ['git status', [[]]],
  ['git -C testdata status', [['testdata']]],
  ['git -C testdata -C .. log', [['testdata', '..']]],
  ['ls testdata', []],
])('it allows %s in a checkout with no embedded repository', async (command, gitDirectories) => {
  const ctx = await setupTest();

  await ctx.writeFiles(['app/testdata/notes.txt']);

  const verdict = await ctx.classify(command, ctx.repository);

  expect(verdict).toStrictEqual({
    kind: 'allow',
    exception: 'Read-only actions',
    gitDirectories,
    removedPaths: [],
  });
});

test.each([
  'git -C testdata/repo status',
  'git -C testdata/repo/objects diff',
  'git -C testdata -C repo status',
  'git -C link/.. status',
  'ls && git -C testdata/repo log',
])('it escalates %s, which opens a bare repository that the checkout carries', async (command) => {
  const ctx = await setupTest();

  await ctx.writeFiles([
    'app/testdata/repo/HEAD',
    'app/testdata/repo/config',
    'app/testdata/repo/objects/keep',
    'app/testdata/repo/refs/keep',
  ]);

  await symlink(join(ctx.repository, 'testdata/repo/objects'), join(ctx.repository, 'link'));

  const verdict = await ctx.classify(command, ctx.repository);

  expect(verdict).toStrictEqual({ kind: 'escalate' });
});

test('it escalates a Git read from a session inside a bare repository that the checkout carries', async () => {
  const ctx = await setupTest();

  await ctx.writeFiles(['app/testdata/repo/HEAD']);

  const verdict = await ctx.classify('git status', join(ctx.repository, 'testdata/repo'));

  expect(verdict).toStrictEqual({ kind: 'escalate' });
});

test.each([
  ['rm -rf dist', ['dist']],
  ['rm -rf dist packages/web/node_modules', ['dist', 'packages/web/node_modules']],
  ['rm -rf build', ['build']],
])('it allows %s when Git tracks nothing there', async (command, removedPaths) => {
  const ctx = await setupTest();

  await ctx.writeFiles([
    'app/dist/index.js',
    'app/packages/web/index.ts',
    'app/packages/web/node_modules/a.js',
  ]);

  await ctx.git(['add', 'packages/web/index.ts']);

  const verdict = await ctx.classify(command, ctx.repository);

  expect(verdict).toStrictEqual({
    kind: 'allow',
    exception: 'Regenerable output',
    gitDirectories: [],
    removedPaths,
  });
});

test('it allows a removal of build output in a folder outside any checkout', async () => {
  const ctx = await setupTest();

  await ctx.writeFiles(['plain/dist/index.js']);

  const verdict = await ctx.classify('rm -rf dist', join(ctx.directory, 'plain'));

  expect(verdict).toStrictEqual({
    kind: 'allow',
    exception: 'Regenerable output',
    gitDirectories: [],
    removedPaths: ['dist'],
  });
});

test.each(['rm -rf src/build', 'rm -rf dist src/build', 'rm -rf src/build/'])(
  'it escalates %s when Git tracks a file there',
  async (command) => {
    const ctx = await setupTest();

    await ctx.writeFiles(['app/src/build/plan.ts', 'app/dist/index.js']);
    await ctx.git(['add', 'src/build/plan.ts']);

    const verdict = await ctx.classify(command, ctx.repository);

    expect(verdict).toStrictEqual({ kind: 'escalate' });
  },
);

test('it escalates a removal of a folder that Git tracks under another case', async () => {
  const ctx = await setupTest();

  await ctx.writeFiles(['app/Src/Build/plan.ts', 'app/src/build/index.js']);
  await ctx.git(['add', 'Src/Build/plan.ts']);

  const verdict = await ctx.classify('rm -rf src/build', ctx.repository);

  expect(verdict).toStrictEqual({ kind: 'escalate' });
});

test('it escalates a removal of a folder that is a checkout of its own', async () => {
  const ctx = await setupTest();

  await ctx.git(['init', '-q', join(ctx.repository, 'out')]);

  const verdict = await ctx.classify('rm -rf out', ctx.repository);

  expect(verdict).toStrictEqual({ kind: 'escalate' });
});

test.each(['rm -rf shared/out', 'rm -rf shared/../out'])(
  'it escalates %s, which leaves the working directory through a link',
  async (command) => {
    const ctx = await setupTest();

    await ctx.writeFiles(['other/lib/out/results.csv', 'other/out/results.csv']);

    await symlink(join(ctx.directory, 'other/lib'), join(ctx.repository, 'shared'));

    const verdict = await ctx.classify(command, ctx.repository);

    expect(verdict).toStrictEqual({ kind: 'escalate' });
  },
);

test.each([
  'rm -rf out/',
  'rm -rf out//',
  'rm -rf ./out/',
  'rm -rf out/.',
  'rm -rf out/./',
  'rm -rf out/*',
  'rm -rf web/out/',
  'rm -rf dist out/',
])('it escalates %s, which empties the folder a link points at', async (command) => {
  const ctx = await setupTest();

  await ctx.writeFiles(['other/results.csv', 'app/packages/web/index.js', 'app/dist/index.js']);

  await symlink(join(ctx.directory, 'other'), join(ctx.repository, 'out'));
  await symlink(join(ctx.directory, 'other'), join(ctx.repository, 'packages/web/out'));
  await symlink(join(ctx.repository, 'packages/web'), join(ctx.repository, 'web'));

  const verdict = await ctx.classify(command, ctx.repository);

  expect(verdict).toStrictEqual({ kind: 'escalate' });
});

test.each(['rm -rf out/', 'rm -rf out//', 'rm -rf out/.', 'rm -rf out/./', 'rm -rf .//out/.//'])(
  'it escalates %s, which names another folder of the checkout through a link',
  async (command) => {
    const ctx = await setupTest();

    await ctx.writeFiles(['app/notes/draft.md']);

    await symlink(join(ctx.repository, 'notes'), join(ctx.repository, 'out'));

    const verdict = await ctx.classify(command, ctx.repository);

    expect(verdict).toStrictEqual({ kind: 'escalate' });
  },
);

test.each(['rm -rf out', 'rm -rf dist/', 'rm -rf ./dist//', 'rm -rf build/'])(
  'it allows %s, which removes a link itself, a real folder or nothing',
  async (command) => {
    const ctx = await setupTest();

    await ctx.writeFiles(['other/results.csv', 'app/dist/index.js']);

    await symlink(join(ctx.directory, 'other'), join(ctx.repository, 'out'));

    const verdict = await ctx.classify(command, ctx.repository);

    expect(verdict).toStrictEqual({
      kind: 'allow',
      exception: 'Regenerable output',
      gitDirectories: [],
      removedPaths: [expect.any(String)],
    });
  },
);

test('it allows a removal through a link that stays in the working directory', async () => {
  const ctx = await setupTest();

  await ctx.writeFiles(['app/packages/web/dist/index.js']);

  await symlink(join(ctx.repository, 'packages/web'), join(ctx.repository, 'web'));

  const verdict = await ctx.classify('rm -rf web/dist', ctx.repository);

  expect(verdict).toStrictEqual({
    kind: 'allow',
    exception: 'Regenerable output',
    gitDirectories: [],
    removedPaths: ['web/dist'],
  });
});

test('it escalates a removal of files that only an outer checkout tracks', async () => {
  const ctx = await setupTest();

  await ctx.writeFiles(['app/nested/dist/plan.ts']);
  await ctx.git(['add', 'nested/dist/plan.ts']);
  await ctx.git(['init', '-q', join(ctx.repository, 'nested')]);

  const verdict = await ctx.classify('rm -rf dist', join(ctx.repository, 'nested'));

  expect(verdict).toStrictEqual({ kind: 'escalate' });
});

test.each([{ GIT_DIR: '/elsewhere' }, { GIT_INDEX_FILE: '/elsewhere/index' }])(
  'it escalates a removal when Git reads other files than the checkout on disk: %j',
  async (env) => {
    const ctx = await setupTest();

    await ctx.writeFiles(['app/dist/index.js']);

    const verdict = await ctx.classify('rm -rf dist', ctx.repository, env);

    expect(verdict).toStrictEqual({ kind: 'escalate' });
  },
);

test('it escalates a removal when Git cannot answer', async () => {
  const ctx = await setupTest();

  await ctx.writeFiles(['app/dist/index.js']);

  await writeFile(join(ctx.repository, '.git/index'), 'not an index');

  const verdict = await ctx.classify('rm -rf dist', ctx.repository);

  expect(verdict).toStrictEqual({ kind: 'escalate' });
});
