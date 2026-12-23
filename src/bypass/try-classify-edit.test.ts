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
  ['checks/lint.sh', { kind: 'jev', reason: 'target is a hook file' }],
  ['team.conf', { kind: 'jev', reason: 'target is git configuration' }],
  ['tools/notes.md', { kind: 'bypass', target: expect.stringMatching(/tools\/notes\.md$/u) }],
] as const)(
  'it reads a write to %s while an included config names tools/hooks',
  async (path, expected) => {
    const ctx = await setupTest();

    await mkdir(join(ctx.repo, 'tools/hooks'), { recursive: true });
    await symlink('../../checks/lint.sh', join(ctx.repo, 'tools/hooks/commit-msg'));
    await mkdir(join(ctx.repo, 'checks'));
    await writeFile(join(ctx.repo, 'checks/lint.sh'), 'true\n');
    await writeFile(join(ctx.repo, 'team.conf'), '[core]\n\thooksPath = tools/hooks\n');

    await runGit(ctx.directory, readGitEnv(ctx.directory), [
      '-C',
      ctx.repo,
      'config',
      'include.path',
      '../team.conf',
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

    expect(classification).toStrictEqual(expected);
  },
);

test.each([
  [
    'a worktree config',
    { file: '.git/config.worktree', text: '[core]\n\thooksPath = tools\n' },
    {},
  ],
  ['a config the reader cannot parse', { file: '.git/config', text: '[core\n' }, {}],
  [
    'a hook command in the config',
    { file: '.git/config', text: '[hook "a"]\n\tcommand = x\n' },
    {},
  ],
  [
    "another user's folder",
    { file: '.git/config', text: '[core]\n\thooksPath = ~mate/hooks\n' },
    {},
  ],
  [
    'a hook command after another section',
    { file: '.git/config', text: '[a "b"] [hook "a"]\n\tcommand = x\n' },
    {},
  ],
  ['settings in the environment', { file: 'notes.md', text: '' }, { GIT_CONFIG_COUNT: '1' }],
])('it sends a write to Jev when the hooks come from %s', async (_label, seed, env) => {
  const ctx = await setupTest();

  await writeFile(join(ctx.repo, seed.file), seed.text);

  const classification = await tryClassifyEdit(
    buildMockActionRequest({
      cwd: ctx.repo,
      toolName: 'Write',
      toolInput: { file_path: 'a.ts', content: 'text\n' },
    }),
    buildMockOwnedScope({ worktrees: [ctx.repo] }),
    { host: buildMockHostEnvironment({ env, home: ctx.directory }), config: {} },
  );

  expect(classification).toStrictEqual({
    kind: 'jev',
    reason: 'the hooks of the checkout cannot be told',
  });
});

test('it sends a write to the file that the Claude settings link to to Jev', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, '.claude'));
  await writeFile(join(ctx.repo, 'claude.json'), '{}');
  await symlink(join(ctx.repo, 'claude.json'), join(ctx.directory, '.claude/settings.json'));

  const classification = await tryClassifyEdit(
    buildMockActionRequest({
      cwd: ctx.repo,
      toolName: 'Write',
      toolInput: { file_path: 'claude.json', content: '{}' },
    }),
    buildMockOwnedScope({ worktrees: [ctx.repo] }),
    { host: buildMockHostEnvironment({ env: {}, home: ctx.directory }), config: {} },
  );

  expect(classification).toStrictEqual({
    kind: 'jev',
    reason: 'target is auto-mode configuration or state',
  });
});

test('it sends a write to Jev that creates the missing file a linked config.json names', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, '.config/auto-mode'), { recursive: true });
  await symlink(join(ctx.repo, 'mine.json'), join(ctx.directory, '.config/auto-mode/config.json'));

  const classification = await tryClassifyEdit(
    buildMockActionRequest({
      cwd: ctx.repo,
      toolName: 'Write',
      toolInput: { file_path: 'mine.json', content: '{}' },
    }),
    buildMockOwnedScope({ worktrees: [ctx.repo] }),
    { host: buildMockHostEnvironment({ env: {}, home: ctx.directory }), config: {} },
  );

  expect(classification).toStrictEqual({
    kind: 'jev',
    reason: 'target is auto-mode configuration or state',
  });
});

test('it sends a write to the file that LEFTHOOK_CONFIG names to Jev', async () => {
  const ctx = await setupTest();

  const classification = await tryClassifyEdit(
    buildMockActionRequest({
      cwd: ctx.repo,
      toolName: 'Write',
      toolInput: { file_path: 'checks.yml', content: 'a: 1\n' },
    }),
    buildMockOwnedScope({ worktrees: [ctx.repo] }),
    {
      host: buildMockHostEnvironment({
        env: { LEFTHOOK_CONFIG: 'checks.yml' },
        home: ctx.directory,
      }),
      config: {},
    },
  );

  expect(classification).toStrictEqual({ kind: 'jev', reason: 'target is a hook file' });
});

test('it classifies nothing when a git config cannot be read', async () => {
  const ctx = await setupTest();

  const classification = await tryClassifyEdit(
    buildMockActionRequest({
      cwd: ctx.repo,
      toolName: 'Write',
      toolInput: { file_path: 'a.ts', content: 'text\n' },
    }),
    buildMockOwnedScope({ worktrees: [ctx.repo] }),
    {
      host: buildMockHostEnvironment({
        env: { GIT_CONFIG_GLOBAL: ctx.repo },
        home: ctx.directory,
      }),
      config: {},
    },
  );

  expect(classification).toBeNull();
});
