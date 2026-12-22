import { expect, onTestFinished, test } from 'bun:test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildMockHostEnvironment } from '../test-utils/factories/build-mock-host-environment.ts';
import { loadClaudeRules } from './load-claude-rules.ts';

async function setupTest(): Promise<{ readonly directory: string; readonly path: string }> {
  const directory = await mkdtemp(join(tmpdir(), 'claude-rules-'));

  onTestFinished(() => rm(directory, { recursive: true, force: true }));

  return { directory, path: join(directory, 'settings.json') };
}

test('it imports explicit rules without credentials or default markers', async () => {
  const ctx = await setupTest();

  await writeFile(
    ctx.path,
    JSON.stringify({
      env: { PRIVATE_TOKEN: 'not-classifier-input' },
      permissions: { allow: ['Bash(*)'] },
      autoMode: {
        environment: ['$defaults', 'Host: example.test'],
        allow: ['$defaults', 'Local cleanup is routine'],
        soft_deny: ['$defaults', 'Require a named database'],
        hard_deny: ['$defaults', 'Never send keys'],
      },
    }),
  );

  const rules = await loadClaudeRules(
    ctx.path,
    buildMockHostEnvironment({ env: {}, home: ctx.directory }),
  );

  expect(rules).toStrictEqual({
    environment: ['Host: example.test'],
    allow: ['Local cleanup is routine'],
    soft_deny: ['Require a named database'],
    hard_deny: ['Never send keys'],
  });
});

test('it uses the shipped policy when the settings file is absent', async () => {
  const ctx = await setupTest();

  const rules = await loadClaudeRules(
    ctx.path,
    buildMockHostEnvironment({ env: {}, home: ctx.directory }),
  );

  expect(rules).toStrictEqual({ environment: [], allow: [], soft_deny: [], hard_deny: [] });
});

test('it reads the settings in the Claude config directory when no path is configured', async () => {
  const ctx = await setupTest();

  await writeFile(
    join(ctx.directory, 'settings.json'),
    JSON.stringify({ autoMode: { allow: ['Local cleanup is routine'] } }),
  );

  const rules = await loadClaudeRules(
    undefined,
    buildMockHostEnvironment({ env: { CLAUDE_CONFIG_DIR: ctx.directory }, home: ctx.directory }),
  );

  expect(rules).toStrictEqual({
    environment: [],
    allow: ['Local cleanup is routine'],
    soft_deny: [],
    hard_deny: [],
  });
});

test('it reads the settings in the home Claude directory when no config directory is set', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, '.claude'));

  await writeFile(
    join(ctx.directory, '.claude', 'settings.json'),
    JSON.stringify({ autoMode: { hard_deny: ['Never send keys'] } }),
  );

  const rules = await loadClaudeRules(
    undefined,
    buildMockHostEnvironment({ env: {}, home: ctx.directory }),
  );

  expect(rules).toStrictEqual({
    environment: [],
    allow: [],
    soft_deny: [],
    hard_deny: ['Never send keys'],
  });
});

test('it disables importing Claude settings when the path is null', async () => {
  const ctx = await setupTest();

  await writeFile(
    join(ctx.directory, 'settings.json'),
    JSON.stringify({ autoMode: { allow: ['x'] } }),
  );

  const rules = await loadClaudeRules(
    null,
    buildMockHostEnvironment({ env: { CLAUDE_CONFIG_DIR: ctx.directory }, home: ctx.directory }),
  );

  expect(rules).toStrictEqual({ environment: [], allow: [], soft_deny: [], hard_deny: [] });
});

test('it refuses settings it cannot read', async () => {
  const ctx = await setupTest();

  await mkdir(ctx.path);

  await expect(
    loadClaudeRules(ctx.path, buildMockHostEnvironment({ env: {}, home: ctx.directory })),
  ).rejects.toThrowWithMessage(Error, 'Claude settings unreadable');
});

test('it refuses settings that are not JSON', async () => {
  const ctx = await setupTest();

  await writeFile(ctx.path, '{');

  await expect(
    loadClaudeRules(ctx.path, buildMockHostEnvironment({ env: {}, home: ctx.directory })),
  ).rejects.toThrowWithMessage(Error, 'Claude settings contain invalid JSON');
});

test('it refuses autoMode settings whose allow entries are not a list', async () => {
  const ctx = await setupTest();

  await writeFile(
    ctx.path,
    JSON.stringify({
      autoMode: {
        environment: ['Host: example.test'],
        allow: 'Local cleanup is routine',
        soft_deny: ['Require a named database'],
        hard_deny: ['Never send keys'],
      },
    }),
  );

  await expect(
    loadClaudeRules(ctx.path, buildMockHostEnvironment({ env: {}, home: ctx.directory })),
  ).rejects.toThrowWithMessage(Error, 'Claude autoMode settings are invalid');
});
