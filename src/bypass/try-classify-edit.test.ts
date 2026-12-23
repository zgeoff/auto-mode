import { expect, onTestFinished, test } from 'bun:test';
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readGitEnv, runGit } from '@zgeoff/testing/git';
import { buildStubEditFileReader } from '../test-utils/build-stub-edit-file-reader.ts';
import { buildMockActionRequest } from '../test-utils/factories/build-mock-action-request.ts';
import { buildMockHostEnvironment } from '../test-utils/factories/build-mock-host-environment.ts';
import { buildMockOwnedScope } from '../test-utils/factories/build-mock-owned-scope.ts';
import { tryClassifyEdit } from './try-classify-edit.ts';

async function setupTest() {
  const created = await mkdtemp(join(tmpdir(), 'auto-mode-try-classify-edit-'));

  onTestFinished(() => rm(created, { recursive: true, force: true }));

  const directory = await realpath(created);

  const repo = join(directory, 'repo');

  await runGit(directory, readGitEnv(directory), ['init', '-q', '-b', 'main', repo]);

  return { directory, repo };
}

test('it lets a Write inside an in-scope checkout skip Jev', async () => {
  const ctx = await setupTest();

  const classification = await tryClassifyEdit(
    buildMockActionRequest({
      cwd: ctx.repo,
      toolName: 'Write',
      toolInput: { file_path: 'src/a.ts', content: 'export const a = 1;\n' },
    }),
    buildMockOwnedScope({ worktrees: [ctx.repo] }),
    { host: buildMockHostEnvironment({ env: {}, home: ctx.directory }), config: {} },
  );

  expect(classification).toStrictEqual({ kind: 'bypass', target: join(ctx.repo, 'src', 'a.ts') });
});

test('it sends an Edit to Jev when its text is not in the file on disk', async () => {
  const ctx = await setupTest();

  await writeFile(join(ctx.repo, 'a.ts'), 'export const a = 2;\n');

  const classification = await tryClassifyEdit(
    buildMockActionRequest({
      cwd: ctx.repo,
      toolName: 'Edit',
      toolInput: { file_path: 'a.ts', old_string: 'a = 1', new_string: 'a = 3' },
    }),
    buildMockOwnedScope({ worktrees: [ctx.repo] }),
    { host: buildMockHostEnvironment({ env: {}, home: ctx.directory }), config: {} },
  );

  expect(classification).toStrictEqual({ kind: 'jev', reason: 'the edit text is not in the file' });
});

test('it classifies nothing for an action that is not a file-tool edit', async () => {
  const classification = await tryClassifyEdit(
    buildMockActionRequest({ cwd: '/w/app', toolName: 'Bash', toolInput: { command: 'ls' } }),
    buildMockOwnedScope({ worktrees: ['/w/app'] }),
    { host: buildMockHostEnvironment({ env: {} }), config: {} },
  );

  expect(classification).toBeNull();
});

test('it classifies nothing when a git override names another checkout', async () => {
  const classification = await tryClassifyEdit(
    buildMockActionRequest({
      cwd: '/w/app',
      toolName: 'Write',
      toolInput: { file_path: 'a.ts', content: 'a' },
    }),
    buildMockOwnedScope({ worktrees: ['/w/app'] }),
    {
      host: buildMockHostEnvironment({ env: { GIT_DIR: '/w/other/.git' } }),
      config: {},
      reader: buildStubEditFileReader({ checkout: '/w/app' }),
    },
  );

  expect(classification).toBeNull();
});

test('it lets an Edit through a link skip Jev when the link resolves inside an in-scope checkout', async () => {
  const classification = await tryClassifyEdit(
    buildMockActionRequest({
      cwd: '/w/app',
      toolName: 'Edit',
      toolInput: { file_path: 'link.ts', old_string: 'a = 1', new_string: 'a = 2' },
    }),
    buildMockOwnedScope({ worktrees: ['/w/app'] }),
    {
      host: buildMockHostEnvironment({ env: {} }),
      config: {},
      reader: buildStubEditFileReader({
        checkout: '/w/app',
        links: { '/w/app/link.ts': '/w/app/a.ts' },
        files: { '/w/app/a.ts': 'export const a = 1;\n' },
      }),
    },
  );

  expect(classification).toStrictEqual({ kind: 'bypass', target: '/w/app/a.ts' });
});

test('it sends an Edit to Jev when its file cannot be read', async () => {
  const classification = await tryClassifyEdit(
    buildMockActionRequest({
      cwd: '/w/app',
      toolName: 'Edit',
      toolInput: { file_path: 'a.ts', old_string: 'a = 1', new_string: 'a = 2' },
    }),
    buildMockOwnedScope({ worktrees: ['/w/app'] }),
    {
      host: buildMockHostEnvironment({ env: {} }),
      config: {},
      reader: buildStubEditFileReader({ checkout: '/w/app', files: {} }),
    },
  );

  expect(classification).toStrictEqual({
    kind: 'jev',
    reason: 'the edit cannot be read in the context of its file',
  });
});

test('it classifies nothing when the checkout of the target cannot be found', async () => {
  const classification = await tryClassifyEdit(
    buildMockActionRequest({
      cwd: '/w/app',
      toolName: 'Write',
      toolInput: { file_path: 'a.ts', content: 'a' },
    }),
    buildMockOwnedScope({ worktrees: ['/w/app'] }),
    {
      host: buildMockHostEnvironment({ env: {} }),
      config: {},
      reader: buildStubEditFileReader({ checkout: '/w/app', checkoutError: 'git failed' }),
    },
  );

  expect(classification).toBeNull();
});

test.each(['rulesPath', 'classifierPath', 'claudeSettingsPath'])(
  'it sends a write to the file that %s names to Jev',
  async (key) => {
    const ctx = await setupTest();

    const classification = await tryClassifyEdit(
      buildMockActionRequest({
        cwd: ctx.repo,
        toolName: 'Write',
        toolInput: { file_path: 'policy/mine.md', content: 'text\n' },
      }),
      buildMockOwnedScope({ worktrees: [ctx.repo] }),
      {
        host: buildMockHostEnvironment({ env: {}, home: ctx.directory }),
        config: { [key]: join(ctx.repo, 'policy/mine.md') },
      },
    );

    expect(classification).toStrictEqual({
      kind: 'jev',
      reason: 'target is auto-mode configuration or state',
    });
  },
);

test('it sends a write to the file that a linked config.json leads to to Jev', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, '.config/auto-mode'), { recursive: true });
  await writeFile(join(ctx.repo, 'settings-of-mine.json'), '{}');

  await symlink(
    join(ctx.repo, 'settings-of-mine.json'),
    join(ctx.directory, '.config/auto-mode/config.json'),
  );

  const classification = await tryClassifyEdit(
    buildMockActionRequest({
      cwd: ctx.repo,
      toolName: 'Write',
      toolInput: { file_path: 'settings-of-mine.json', content: '{}' },
    }),
    buildMockOwnedScope({ worktrees: [ctx.repo] }),
    { host: buildMockHostEnvironment({ env: {}, home: ctx.directory }), config: {} },
  );

  expect(classification).toStrictEqual({
    kind: 'jev',
    reason: 'target is auto-mode configuration or state',
  });
});

test.each([
  ['tools/hooks/pre-commit', { kind: 'jev', reason: 'target is a hook file' }],
  ['tools/notes.md', { kind: 'bypass' }],
])('it reads a write to %s while core.hooksPath names tools/hooks', async (path, expected) => {
  const ctx = await setupTest();

  await runGit(ctx.directory, readGitEnv(ctx.directory), [
    '-C',
    ctx.repo,
    'config',
    'core.hooksPath',
    'tools/hooks',
  ]);

  const classification = await tryClassifyEdit(
    buildMockActionRequest({
      cwd: ctx.repo,
      toolName: 'Write',
      toolInput: { file_path: path, content: 'text\n' },
    }),
    buildMockOwnedScope({ worktrees: [ctx.repo] }),
    { host: buildMockHostEnvironment({ env: {}, home: ctx.directory }), config: {} },
  );

  expect(classification).toMatchObject(expected);
});

test('it sends a write to Jev when the config that names the hooks folder cannot be read', async () => {
  const ctx = await setupTest();

  await writeFile(join(ctx.repo, '.git/config.worktree'), '[core]\n\thooksPath = tools\n');

  const classification = await tryClassifyEdit(
    buildMockActionRequest({
      cwd: ctx.repo,
      toolName: 'Write',
      toolInput: { file_path: 'a.ts', content: 'text\n' },
    }),
    buildMockOwnedScope({ worktrees: [ctx.repo] }),
    { host: buildMockHostEnvironment({ env: {}, home: ctx.directory }), config: {} },
  );

  expect(classification).toStrictEqual({
    kind: 'jev',
    reason: 'the hooks folder of the checkout cannot be read',
  });
});
