import { expect, onTestFinished, test } from 'bun:test';
import { mkdir, mkdtemp, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { readGitEnv, runGit } from '@zgeoff/testing/git';
import { buildStubLockClock } from '../test-utils/build-stub-lock-clock.ts';
import { buildStubPullRequestReader } from '../test-utils/build-stub-pull-request-reader.ts';
import { buildStubScopeEventVerifier } from '../test-utils/build-stub-scope-event-verifier.ts';
import { buildMockScopeRecordRequest } from '../test-utils/factories/build-mock-scope-record-request.ts';
import { buildMockSessionScope } from '../test-utils/factories/build-mock-session-scope.ts';
import { loadSessionScope } from './load-session-scope.ts';
import { updateSessionScope } from './update-session-scope.ts';

async function setupTest() {
  const created = await mkdtemp(join(tmpdir(), 'auto-mode-record-'));

  onTestFinished(() => rm(created, { recursive: true, force: true }));

  const root = await realpath(created);

  const repo = join(root, 'app');

  await runGit(root, readGitEnv(root), ['init', '-q', '-b', 'main', repo]);
  await runGit(root, readGitEnv(root), ['-C', repo, 'commit', '-q', '--allow-empty', '-m', 'init']);

  return { root, repo };
}

test('it records a worktree and its branch made during the call and writes them to the session scope', async () => {
  const ctx = await setupTest();

  const startedAt = Date.now();

  await runGit(ctx.root, readGitEnv(ctx.root), [
    '-C',
    ctx.repo,
    'worktree',
    'add',
    '.worktrees/x',
    '-b',
    'feat/x',
  ]);

  const request = buildMockScopeRecordRequest({
    sessionID: 'session-1',
    cwd: ctx.repo,
    startedAt,
    command: 'git worktree add .worktrees/x -b feat/x',
  });

  const scope = await updateSessionScope(request, {
    now: Date.now(),
    stateDir: join(ctx.root, 'state'),
    home: ctx.root,
    env: {},
    ...buildStubPullRequestReader([]),
  });

  // The file name is the first 32 hex digits of `printf session-1 | sha256sum`.
  const written = await loadSessionScope(
    join(ctx.root, 'state', 'session-scope', '84097828fc31a8c8d29210df48901a85.json'),
  );

  expect(scope).toStrictEqual({
    worktrees: [join(ctx.repo, '.worktrees', 'x')],
    branches: [{ name: 'feat/x', commonDir: join(ctx.repo, '.git') }],
    pullRequests: [],
  });

  expect(written).toStrictEqual({
    worktrees: [join(ctx.repo, '.worktrees', 'x')],
    branches: [{ name: 'feat/x', commonDir: join(ctx.repo, '.git') }],
    pullRequests: [],
  });
});

test('it ties a recorded branch to the repository the session made it in', async () => {
  const ctx = await setupTest();

  const other = join(ctx.root, 'other');

  await runGit(ctx.root, readGitEnv(ctx.root), ['init', '-q', '-b', 'main', other]);

  await runGit(ctx.root, readGitEnv(ctx.root), [
    '-C',
    other,
    'commit',
    '-q',
    '--allow-empty',
    '-m',
    'init',
  ]);

  const startedAt = Date.now();

  await runGit(ctx.root, readGitEnv(ctx.root), ['-C', ctx.repo, 'branch', 'shared']);
  await runGit(ctx.root, readGitEnv(ctx.root), ['-C', other, 'branch', 'shared']);

  const request = buildMockScopeRecordRequest({
    cwd: ctx.repo,
    startedAt,
    command: 'git branch shared',
  });

  const scope = await updateSessionScope(request, {
    now: Date.now(),
    stateDir: join(ctx.root, 'state'),
    home: ctx.root,
    env: {},
    ...buildStubPullRequestReader([]),
  });

  expect(scope).toStrictEqual({
    worktrees: [],
    branches: [{ name: 'shared', commonDir: join(ctx.repo, '.git') }],
    pullRequests: [],
  });
});

test('it records no worktree or branch that existed before the call started', async () => {
  const ctx = await setupTest();

  await runGit(ctx.root, readGitEnv(ctx.root), [
    '-C',
    ctx.repo,
    'worktree',
    'add',
    '.worktrees/x',
    '-b',
    'feat/x',
  ]);

  await runGit(ctx.root, readGitEnv(ctx.root), ['-C', ctx.repo, 'branch', 'feat/y']);

  const scope = await updateSessionScope(
    buildMockScopeRecordRequest({
      cwd: ctx.repo,
      startedAt: Date.now() + 5000,
      command: 'git worktree add .worktrees/x -b feat/x; git checkout -b feat/y',
    }),
    {
      now: Date.now(),
      stateDir: join(ctx.root, 'state'),
      home: ctx.root,
      env: {},
      ...buildStubPullRequestReader([]),
    },
  );

  expect(scope).toStrictEqual({ worktrees: [], branches: [], pullRequests: [] });
});

test('it records nothing when the command fails on a worktree made just before the call', async () => {
  const ctx = await setupTest();

  await runGit(ctx.root, readGitEnv(ctx.root), [
    '-C',
    ctx.repo,
    'worktree',
    'add',
    '.worktrees/x',
    '-b',
    'feat/x',
  ]);

  const link = await stat(join(ctx.repo, '.worktrees', 'x', '.git'));

  const scope = await updateSessionScope(
    buildMockScopeRecordRequest({
      cwd: ctx.repo,
      startedAt: link.mtimeMs + 1000,
      command: 'git worktree add .worktrees/x -b feat/x',
      resultText: "fatal: a branch named 'feat/x' already exists",
    }),
    {
      now: Date.now(),
      stateDir: join(ctx.root, 'state'),
      home: ctx.root,
      env: {},
      ...buildStubPullRequestReader([]),
    },
  );

  expect(scope).toStrictEqual({ worktrees: [], branches: [], pullRequests: [] });
});

test('it records a branch reset by checkout -B as nothing, since it already existed', async () => {
  const ctx = await setupTest();

  await runGit(ctx.root, readGitEnv(ctx.root), ['-C', ctx.repo, 'branch', 'feat/y']);

  const scope = await updateSessionScope(
    buildMockScopeRecordRequest({
      cwd: ctx.repo,
      startedAt: Date.now() + 5000,
      command: 'git checkout -B feat/y',
    }),
    {
      now: Date.now(),
      stateDir: join(ctx.root, 'state'),
      home: ctx.root,
      env: {},
      ...buildStubPullRequestReader([]),
    },
  );

  expect(scope).toStrictEqual({ worktrees: [], branches: [], pullRequests: [] });
});

test('it records a PR the forge dates from the call, with the head branch it reports', async () => {
  const ctx = await setupTest();

  await runGit(ctx.root, readGitEnv(ctx.root), [
    '-C',
    ctx.repo,
    'remote',
    'add',
    'origin',
    'git@github.com:dev/app.git',
  ]);

  const startedAt = Date.now();

  const scope = await updateSessionScope(
    buildMockScopeRecordRequest({
      cwd: ctx.repo,
      startedAt,
      command: 'gh pr create --fill',
      resultText: 'https://github.com/dev/app/pull/12\n',
    }),
    {
      now: Date.now(),
      stateDir: join(ctx.root, 'state'),
      home: ctx.root,
      env: {},
      ...buildStubPullRequestReader([
        {
          repository: 'github.com/dev/app',
          number: 12,
          head: 'feat/x',
          createdAt: startedAt + 900,
        },
      ]),
    },
  );

  expect(scope).toStrictEqual({
    worktrees: [],
    branches: [],
    pullRequests: [{ number: 12, head: 'feat/x', repository: 'github.com/dev/app' }],
  });
});

test('it records no PR that already existed when gh pr create printed its address', async () => {
  const ctx = await setupTest();

  await runGit(ctx.root, readGitEnv(ctx.root), [
    '-C',
    ctx.repo,
    'remote',
    'add',
    'origin',
    'git@github.com:dev/app.git',
  ]);

  const startedAt = Date.now();

  const scope = await updateSessionScope(
    buildMockScopeRecordRequest({
      cwd: ctx.repo,
      startedAt,
      command: 'gh pr create --fill',
      resultText:
        'a pull request for branch "feat/x" into branch "main" already exists:\nhttps://github.com/dev/app/pull/12\n',
    }),
    {
      now: Date.now(),
      stateDir: join(ctx.root, 'state'),
      home: ctx.root,
      env: {},
      ...buildStubPullRequestReader([
        {
          repository: 'github.com/dev/app',
          number: 12,
          head: 'feat/x',
          createdAt: startedAt - 3_600_000,
        },
      ]),
    },
  );

  expect(scope).toStrictEqual({ worktrees: [], branches: [], pullRequests: [] });
});

test('it records no PR printed for another repository', async () => {
  const ctx = await setupTest();

  await runGit(ctx.root, readGitEnv(ctx.root), [
    '-C',
    ctx.repo,
    'remote',
    'add',
    'origin',
    'git@github.com:dev/app.git',
  ]);

  const startedAt = Date.now();

  const scope = await updateSessionScope(
    buildMockScopeRecordRequest({
      cwd: ctx.repo,
      startedAt,
      command: 'gh pr create --fill',
      resultText: 'https://github.com/someone/app/pull/12\n',
    }),
    {
      now: Date.now(),
      stateDir: join(ctx.root, 'state'),
      home: ctx.root,
      env: {},
      ...buildStubPullRequestReader([
        { repository: 'github.com/someone/app', number: 12, head: 'feat/x', createdAt: startedAt },
      ]),
    },
  );

  expect(scope).toStrictEqual({ worktrees: [], branches: [], pullRequests: [] });
});

test('it records no PR the forge does not know', async () => {
  const ctx = await setupTest();

  await runGit(ctx.root, readGitEnv(ctx.root), [
    '-C',
    ctx.repo,
    'remote',
    'add',
    'origin',
    'git@github.com:dev/app.git',
  ]);

  const scope = await updateSessionScope(
    buildMockScopeRecordRequest({
      cwd: ctx.repo,
      startedAt: Date.now(),
      command: 'gh pr create --fill',
      resultText: 'https://github.com/dev/app/pull/99\n',
    }),
    {
      now: Date.now(),
      stateDir: join(ctx.root, 'state'),
      home: ctx.root,
      env: {},
      ...buildStubPullRequestReader([]),
    },
  );

  expect(scope).toStrictEqual({ worktrees: [], branches: [], pullRequests: [] });
});

test('it keeps every branch when calls of one session record at the same time', async () => {
  const ctx = await setupTest();

  const names = Array.from({ length: 10 }, (_, index) => `feat/${String(index)}`);
  const startedAt = Date.now();

  for (const name of names) {
    await runGit(ctx.root, readGitEnv(ctx.root), ['-C', ctx.repo, 'branch', name]);
  }

  // The file name is the first 32 hex digits of `printf session-1 | sha256sum`.
  const path = join(ctx.root, 'state', 'session-scope', '84097828fc31a8c8d29210df48901a85.json');
  const lockClock = buildStubLockClock({ startAt: startedAt, advancesOnWait: false });

  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await writeFile(`${path}.lock`, '');

  const recording = Promise.all(
    names.map((name) =>
      updateSessionScope(
        buildMockScopeRecordRequest({
          sessionID: 'session-1',
          cwd: ctx.repo,
          startedAt,
          command: `git branch ${name}`,
        }),
        {
          now: Date.now(),
          stateDir: join(ctx.root, 'state'),
          home: ctx.root,
          env: {},
          ...buildStubPullRequestReader([]),
          lockClock,
        },
      ),
    ),
  );

  await lockClock.waited;

  const scopeWhileHeld = await loadSessionScope(path);

  await rm(`${path}.lock`);
  await recording;

  const written = await loadSessionScope(path);

  expect(lockClock.wait).toHaveBeenCalled();
  expect(scopeWhileHeld).toStrictEqual({ worktrees: [], branches: [], pullRequests: [] });

  expect(written).toStrictEqual({
    worktrees: [],
    branches: expect.toIncludeSameMembers(
      names.map((name) => ({ name, commonDir: join(ctx.repo, '.git') })),
    ),
    pullRequests: [],
  });
});

test('it records the worktree and branch that worktrunk made during the call', async () => {
  const ctx = await setupTest();

  const startedAt = Date.now();

  // Worktrunk adds the worktree through Git, at a path its own config picks.
  await runGit(ctx.root, readGitEnv(ctx.root), [
    '-C',
    ctx.repo,
    'worktree',
    'add',
    '../app.fix-a',
    '-b',
    'fix/a',
  ]);

  const scope = await updateSessionScope(
    buildMockScopeRecordRequest({
      cwd: ctx.repo,
      startedAt,
      command: 'wt switch --create fix/a',
    }),
    {
      now: Date.now(),
      stateDir: join(ctx.root, 'state'),
      home: ctx.root,
      env: {},
      ...buildStubPullRequestReader([]),
    },
  );

  expect(scope).toStrictEqual({
    worktrees: [join(ctx.root, 'app.fix-a')],
    branches: [{ name: 'fix/a', commonDir: join(ctx.repo, '.git') }],
    pullRequests: [],
  });
});

test('it records nothing when worktrunk only switches to a worktree from before the call', async () => {
  const ctx = await setupTest();

  await runGit(ctx.root, readGitEnv(ctx.root), [
    '-C',
    ctx.repo,
    'worktree',
    'add',
    '../app.mate',
    '-b',
    'mate',
  ]);

  const scope = await updateSessionScope(
    buildMockScopeRecordRequest({
      cwd: ctx.repo,
      startedAt: Date.now() + 5000,
      command: 'wt switch mate',
    }),
    {
      now: Date.now(),
      stateDir: join(ctx.root, 'state'),
      home: ctx.root,
      env: {},
      ...buildStubPullRequestReader([]),
    },
  );

  expect(scope).toStrictEqual({ worktrees: [], branches: [], pullRequests: [] });
});

test('it records a branch whose call waited hours for approval', async () => {
  const ctx = await setupTest();

  await runGit(ctx.root, readGitEnv(ctx.root), ['-C', ctx.repo, 'branch', 'feat/slow']);

  const scope = await updateSessionScope(
    buildMockScopeRecordRequest({
      cwd: ctx.repo,
      startedAt: Date.now() - 8 * 60 * 60_000,
      command: 'git branch feat/slow',
    }),
    {
      now: Date.now(),
      stateDir: join(ctx.root, 'state'),
      home: ctx.root,
      env: {},
      ...buildStubPullRequestReader([]),
    },
  );

  expect(scope).toStrictEqual({
    worktrees: [],
    branches: [{ name: 'feat/slow', commonDir: join(ctx.repo, '.git') }],
    pullRequests: [],
  });
});

test('it records no branch that was made while the call waited for approval', async () => {
  const ctx = await setupTest();

  await runGit(ctx.root, readGitEnv(ctx.root), ['-C', ctx.repo, 'branch', 'feat/mate']);

  const scope = await updateSessionScope(
    buildMockScopeRecordRequest({
      cwd: ctx.repo,
      startedAt: Date.now() - 60_000,
      command: 'git branch feat/mate',
    }),
    {
      now: Date.now() + 60 * 60_000,
      stateDir: join(ctx.root, 'state'),
      home: ctx.root,
      env: {},
      ...buildStubPullRequestReader([]),
    },
  );

  expect(scope).toStrictEqual({ worktrees: [], branches: [], pullRequests: [] });
});

test('it records nothing for a call that claims to have started long ago', async () => {
  const ctx = await setupTest();

  await runGit(ctx.root, readGitEnv(ctx.root), ['-C', ctx.repo, 'branch', 'feat/old']);

  const scope = await updateSessionScope(
    buildMockScopeRecordRequest({ cwd: ctx.repo, startedAt: 1, command: 'git branch feat/old' }),
    {
      now: Date.now(),
      stateDir: join(ctx.root, 'state'),
      home: ctx.root,
      env: {},
      ...buildStubPullRequestReader([]),
    },
  );

  expect(scope).toStrictEqual({ worktrees: [], branches: [], pullRequests: [] });
});

test('it records every PR one call created', async () => {
  const ctx = await setupTest();

  await runGit(ctx.root, readGitEnv(ctx.root), [
    '-C',
    ctx.repo,
    'remote',
    'add',
    'origin',
    'git@github.com:dev/app.git',
  ]);

  const startedAt = Date.now();

  const scope = await updateSessionScope(
    buildMockScopeRecordRequest({
      cwd: ctx.repo,
      startedAt,
      command: 'gh pr create --head feat/a --fill && gh pr create --head feat/b --fill',
      resultText: 'https://github.com/dev/app/pull/3\nhttps://github.com/dev/app/pull/4\n',
    }),
    {
      now: Date.now(),
      stateDir: join(ctx.root, 'state'),
      home: ctx.root,
      env: {},
      ...buildStubPullRequestReader([
        { repository: 'github.com/dev/app', number: 3, head: 'feat/a', createdAt: startedAt },
        { repository: 'github.com/dev/app', number: 4, head: 'feat/b', createdAt: startedAt },
      ]),
    },
  );

  expect(scope).toStrictEqual({
    worktrees: [],
    branches: [],
    pullRequests: [
      { repository: 'github.com/dev/app', number: 3, head: 'feat/a' },
      { repository: 'github.com/dev/app', number: 4, head: 'feat/b' },
    ],
  });
});

test('it records the worktree and branch that the check of a claimed event confirms', async () => {
  const ctx = await setupTest();

  const verifier = buildStubScopeEventVerifier({
    confirms: buildMockSessionScope({
      worktrees: [join(ctx.root, 'app-fix')],
      branches: [{ name: 'fix/a', commonDir: join(ctx.repo, '.git') }],
      pullRequests: [],
    }),
  });

  const scope = await updateSessionScope(
    buildMockScopeRecordRequest({
      sessionID: 'session-1',
      cwd: ctx.repo,
      startedAt: 1000,
      command: 'git worktree add ../app-fix -b fix/a',
      resultText: '',
    }),
    {
      now: 1000,
      stateDir: join(ctx.root, 'state'),
      home: ctx.root,
      env: {},
      ...buildStubPullRequestReader([]),
      ...verifier,
    },
  );

  expect(scope).toStrictEqual({
    worktrees: [join(ctx.root, 'app-fix')],
    branches: [{ name: 'fix/a', commonDir: join(ctx.repo, '.git') }],
    pullRequests: [],
  });
});

test('it writes the confirmed worktree and branch to the session scope', async () => {
  const ctx = await setupTest();

  const verifier = buildStubScopeEventVerifier({
    confirms: buildMockSessionScope({
      worktrees: [join(ctx.root, 'app-fix')],
      branches: [{ name: 'fix/a', commonDir: join(ctx.repo, '.git') }],
      pullRequests: [],
    }),
  });

  await updateSessionScope(
    buildMockScopeRecordRequest({
      sessionID: 'session-1',
      cwd: ctx.repo,
      startedAt: 1000,
      command: 'git worktree add ../app-fix -b fix/a',
      resultText: '',
    }),
    {
      now: 1000,
      stateDir: join(ctx.root, 'state'),
      home: ctx.root,
      env: {},
      ...buildStubPullRequestReader([]),
      ...verifier,
    },
  );

  // The file name is the first 32 hex digits of `printf session-1 | sha256sum`.
  const written = await loadSessionScope(
    join(ctx.root, 'state', 'session-scope', '84097828fc31a8c8d29210df48901a85.json'),
  );

  expect(written).toStrictEqual({
    worktrees: [join(ctx.root, 'app-fix')],
    branches: [{ name: 'fix/a', commonDir: join(ctx.repo, '.git') }],
    pullRequests: [],
  });
});

test('it records nothing for a claimed event whose check fails', async () => {
  const ctx = await setupTest();

  const scope = await updateSessionScope(
    buildMockScopeRecordRequest({
      sessionID: 'session-1',
      cwd: ctx.repo,
      startedAt: 1000,
      command: 'git worktree add ../app-fix -b fix/a',
      resultText: '',
    }),
    {
      now: 1000,
      stateDir: join(ctx.root, 'state'),
      home: ctx.root,
      env: {},
      ...buildStubPullRequestReader([]),
      ...buildStubScopeEventVerifier({ fails: 'the checkout is gone' }),
    },
  );

  expect(scope).toStrictEqual({ worktrees: [], branches: [], pullRequests: [] });
});
