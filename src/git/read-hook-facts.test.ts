import { expect, onTestFinished, test } from 'bun:test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildCountingHookFactsFiles } from '../test-utils/build-counting-hook-facts-files.ts';
import { nodeHookFactsFiles } from './node-hook-facts-files.ts';
import { readHookFacts } from './read-hook-facts.ts';

async function setupTest(): Promise<{ readonly directory: string }> {
  const directory = await mkdtemp(join(tmpdir(), 'hook-facts-'));

  onTestFinished(() => rm(directory, { recursive: true, force: true }));

  return { directory };
}

test('it reads the common hooks folder and no lefthook config from a checkout that sets neither', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'repo', '.git'), { recursive: true });

  const facts = await readHookFacts(
    {
      worktree: join(ctx.directory, 'repo'),
      gitDir: join(ctx.directory, 'repo', '.git'),
      commonDir: join(ctx.directory, 'repo', '.git'),
    },
    {
      env: { GIT_CONFIG_SYSTEM: join(ctx.directory, 'gitconfig') },
      home: join(ctx.directory, 'home'),
    },
    nodeHookFactsFiles,
    [],
  );

  expect(facts).toStrictEqual({
    worktree: join(ctx.directory, 'repo'),
    hooksDirectory: join(ctx.directory, 'repo', '.git', 'hooks'),
    defaultHooksDirectory: join(ctx.directory, 'repo', '.git', 'hooks'),
    lefthookConfig: null,
    layerHooks: { system: null, global: null, repository: null },
    configFileHooks: {},
  });
});

test('it reads a relative core.hooksPath from the worktree root and the config lefthook loads first', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'repo', '.git', 'worktrees', 'feat'), { recursive: true });
  await mkdir(join(ctx.directory, 'repo', '.worktrees', 'feat'), { recursive: true });

  await writeFile(
    join(ctx.directory, 'repo', '.git', 'config'),
    [
      '[core]',
      '\tbare = false',
      '\tHooksPath = "githooks" ; shared',
      '[user]',
      '\thooksPath = no',
      '',
    ].join('\n'),
  );

  await writeFile(join(ctx.directory, 'repo', '.worktrees', 'feat', 'lefthook.yaml'), '');
  await writeFile(join(ctx.directory, 'repo', '.worktrees', 'feat', '.lefthook.yml'), '');

  const facts = await readHookFacts(
    {
      worktree: join(ctx.directory, 'repo', '.worktrees', 'feat'),
      gitDir: join(ctx.directory, 'repo', '.git', 'worktrees', 'feat'),
      commonDir: join(ctx.directory, 'repo', '.git'),
    },
    {
      env: { GIT_CONFIG_SYSTEM: join(ctx.directory, 'gitconfig') },
      home: join(ctx.directory, 'home'),
    },
    nodeHookFactsFiles,
    [],
  );

  expect(facts).toStrictEqual({
    worktree: join(ctx.directory, 'repo', '.worktrees', 'feat'),
    hooksDirectory: join(ctx.directory, 'repo', '.worktrees', 'feat', 'githooks'),
    defaultHooksDirectory: join(ctx.directory, 'repo', '.git', 'hooks'),
    lefthookConfig: join(ctx.directory, 'repo', '.worktrees', 'feat', '.lefthook.yml'),
    layerHooks: {
      system: null,
      global: null,
      repository: join(ctx.directory, 'repo', '.worktrees', 'feat', 'githooks'),
    },
    configFileHooks: {},
  });
});

test('it reads the user core.hooksPath under home when the repository sets none', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'repo', '.git'), { recursive: true });
  await mkdir(join(ctx.directory, 'xdg', 'git'), { recursive: true });
  await mkdir(join(ctx.directory, 'home'), { recursive: true });

  await writeFile(
    join(ctx.directory, 'xdg', 'git', 'config'),
    '[core]\n\thooksPath = /srv/xdg-hooks\n',
  );

  await writeFile(join(ctx.directory, 'home', '.gitconfig'), '[core]\n\thooksPath = ~/hooks\n');

  const facts = await readHookFacts(
    {
      worktree: join(ctx.directory, 'repo'),
      gitDir: join(ctx.directory, 'repo', '.git'),
      commonDir: join(ctx.directory, 'repo', '.git'),
    },
    {
      env: {
        XDG_CONFIG_HOME: join(ctx.directory, 'xdg'),
        GIT_CONFIG_SYSTEM: join(ctx.directory, 'gitconfig'),
      },
      home: join(ctx.directory, 'home'),
    },
    nodeHookFactsFiles,
    [],
  );

  expect(facts?.hooksDirectory).toBe(join(ctx.directory, 'home', 'hooks'));
});

test('it reads the default user config when XDG_CONFIG_HOME is empty', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'repo', '.git'), { recursive: true });
  await mkdir(join(ctx.directory, 'home', '.config', 'git'), { recursive: true });

  await writeFile(
    join(ctx.directory, 'home', '.config', 'git', 'config'),
    '[core]\n\thooksPath = /srv/hooks\n',
  );

  const facts = await readHookFacts(
    {
      worktree: join(ctx.directory, 'repo'),
      gitDir: join(ctx.directory, 'repo', '.git'),
      commonDir: join(ctx.directory, 'repo', '.git'),
    },
    {
      env: { XDG_CONFIG_HOME: '', GIT_CONFIG_SYSTEM: join(ctx.directory, 'gitconfig') },
      home: join(ctx.directory, 'home'),
    },
    nodeHookFactsFiles,
    [],
  );

  expect(facts?.hooksDirectory).toBe('/srv/hooks');
});

test('it reads the repository core.hooksPath over the user one', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'repo', '.git'), { recursive: true });
  await mkdir(join(ctx.directory, 'home'), { recursive: true });
  await writeFile(join(ctx.directory, 'home', '.gitconfig'), '[core]\n\thooksPath = ~/hooks\n');

  await writeFile(
    join(ctx.directory, 'repo', '.git', 'config'),
    '[core]\n\thooksPath = /srv/repo-hooks\n',
  );

  const facts = await readHookFacts(
    {
      worktree: join(ctx.directory, 'repo'),
      gitDir: join(ctx.directory, 'repo', '.git'),
      commonDir: join(ctx.directory, 'repo', '.git'),
    },
    {
      env: { GIT_CONFIG_SYSTEM: join(ctx.directory, 'gitconfig') },
      home: join(ctx.directory, 'home'),
    },
    nodeHookFactsFiles,
    [],
  );

  expect(facts?.hooksDirectory).toBe('/srv/repo-hooks');
});

test('it reads core.hooksPath from a file the repository config includes, from the including folder', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'repo', '.git', 'shared'), { recursive: true });

  await writeFile(
    join(ctx.directory, 'repo', '.git', 'config'),
    '[include]\n\tpath = shared/hooks.config\n',
  );

  await writeFile(
    join(ctx.directory, 'repo', '.git', 'shared', 'hooks.config'),
    '[core]\n\thooksPath = .checks\n',
  );

  const facts = await readHookFacts(
    {
      worktree: join(ctx.directory, 'repo'),
      gitDir: join(ctx.directory, 'repo', '.git'),
      commonDir: join(ctx.directory, 'repo', '.git'),
    },
    {
      env: { GIT_CONFIG_SYSTEM: join(ctx.directory, 'gitconfig') },
      home: join(ctx.directory, 'home'),
    },
    nodeHookFactsFiles,
    [],
  );

  expect(facts?.hooksDirectory).toBe(join(ctx.directory, 'repo', '.checks'));
});

test('it reads a core.hooksPath set after an include over the included one, and skips a missing include', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'repo', '.git'), { recursive: true });
  await mkdir(join(ctx.directory, 'home'), { recursive: true });

  await writeFile(
    join(ctx.directory, 'home', '.gitconfig'),
    [
      '[include]',
      '\tpath = ~/.gitconfig.hooks',
      '[core]',
      '\thooksPath = /srv/user-hooks',
      '[include]',
      '\tpath = ~/.gitconfig.missing',
      '',
    ].join('\n'),
  );

  await writeFile(
    join(ctx.directory, 'home', '.gitconfig.hooks'),
    '[core]\n\thooksPath = /srv/included-hooks\n',
  );

  const facts = await readHookFacts(
    {
      worktree: join(ctx.directory, 'repo'),
      gitDir: join(ctx.directory, 'repo', '.git'),
      commonDir: join(ctx.directory, 'repo', '.git'),
    },
    {
      env: { GIT_CONFIG_SYSTEM: join(ctx.directory, 'gitconfig') },
      home: join(ctx.directory, 'home'),
    },
    nodeHookFactsFiles,
    [],
  );

  expect(facts?.hooksDirectory).toBe('/srv/user-hooks');
});

test('it reads no hook facts from a config with an includeIf', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'repo', '.git'), { recursive: true });

  await writeFile(
    join(ctx.directory, 'repo', '.git', 'config'),
    '[includeIf "gitdir:~/work/"]\n\tpath = work.config\n',
  );

  const facts = await readHookFacts(
    {
      worktree: join(ctx.directory, 'repo'),
      gitDir: join(ctx.directory, 'repo', '.git'),
      commonDir: join(ctx.directory, 'repo', '.git'),
    },
    {
      env: { GIT_CONFIG_SYSTEM: join(ctx.directory, 'gitconfig') },
      home: join(ctx.directory, 'home'),
    },
    nodeHookFactsFiles,
    [],
  );

  expect(facts).toBeNull();
});

test('it reads no hook facts from a config that includes itself', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'repo', '.git'), { recursive: true });
  await writeFile(join(ctx.directory, 'repo', '.git', 'config'), '[include]\n\tpath = config\n');

  const facts = await readHookFacts(
    {
      worktree: join(ctx.directory, 'repo'),
      gitDir: join(ctx.directory, 'repo', '.git'),
      commonDir: join(ctx.directory, 'repo', '.git'),
    },
    {
      env: { GIT_CONFIG_SYSTEM: join(ctx.directory, 'gitconfig') },
      home: join(ctx.directory, 'home'),
    },
    nodeHookFactsFiles,
    [],
  );

  expect(facts).toBeNull();
});

test('it rejects when a git config file cannot be read', async () => {
  await expect(
    readHookFacts(
      { worktree: '/srv/harbor', gitDir: '/srv/harbor/.git', commonDir: '/srv/harbor/.git' },
      { env: {}, home: '/home/robin' },
      {
        readText: () => Promise.reject(new Error('EACCES: permission denied')),
        probeFile: () => Promise.resolve(false),
      },
      [],
    ),
  ).rejects.toThrowWithMessage(Error, /EACCES/u);
});

test('it rejects when a lefthook config cannot be probed', async () => {
  await expect(
    readHookFacts(
      { worktree: '/srv/harbor', gitDir: '/srv/harbor/.git', commonDir: '/srv/harbor/.git' },
      { env: {}, home: '/home/robin' },
      {
        readText: () => Promise.resolve(null),
        probeFile: () => Promise.reject(new Error('EACCES: permission denied')),
      },
      [],
    ),
  ).rejects.toThrowWithMessage(Error, /EACCES/u);
});

test('it reads the hooks folder through the files its caller passes', async () => {
  const configs: Readonly<Record<string, string>> = {
    '/srv/harbor/.git/config': '[include]\n\tpath = hooks.config\n',
    '/srv/harbor/.git/hooks.config': '[core]\n\thooksPath = .checks\n',
  };

  const facts = await readHookFacts(
    { worktree: '/srv/harbor', gitDir: '/srv/harbor/.git', commonDir: '/srv/harbor/.git' },
    { env: {}, home: '/home/robin' },
    {
      readText: (path) => Promise.resolve(configs[path] ?? null),
      probeFile: (path) => Promise.resolve(path === '/srv/harbor/lefthook.toml'),
    },
    [],
  );

  expect(facts).toStrictEqual({
    worktree: '/srv/harbor',
    hooksDirectory: '/srv/harbor/.checks',
    defaultHooksDirectory: '/srv/harbor/.git/hooks',
    lefthookConfig: '/srv/harbor/lefthook.toml',
    layerHooks: { system: null, global: null, repository: '/srv/harbor/.checks' },
    configFileHooks: {},
  });
});

test('it reads the system core.hooksPath from /etc/gitconfig under the user and repository ones', async () => {
  const configs: Readonly<Record<string, string>> = {
    '/etc/gitconfig': '[core]\n\thooksPath = /srv/shared-hooks\n',
  };

  const facts = await readHookFacts(
    { worktree: '/srv/harbor', gitDir: '/srv/harbor/.git', commonDir: '/srv/harbor/.git' },
    { env: {}, home: '/home/robin' },
    {
      readText: (path) => Promise.resolve(configs[path] ?? null),
      probeFile: () => Promise.resolve(false),
    },
    [],
  );

  expect(facts).toStrictEqual({
    worktree: '/srv/harbor',
    hooksDirectory: '/srv/shared-hooks',
    defaultHooksDirectory: '/srv/harbor/.git/hooks',
    lefthookConfig: null,
    layerHooks: { system: '/srv/shared-hooks', global: null, repository: null },
    configFileHooks: {},
  });
});

test('it reads the user core.hooksPath over the system one', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'repo', '.git'), { recursive: true });
  await mkdir(join(ctx.directory, 'home'), { recursive: true });
  await writeFile(join(ctx.directory, 'gitconfig'), '[core]\n\thooksPath = /srv/shared-hooks\n');

  await writeFile(
    join(ctx.directory, 'home', '.gitconfig'),
    '[core]\n\thooksPath = /srv/user-hooks\n',
  );

  const facts = await readHookFacts(
    {
      worktree: join(ctx.directory, 'repo'),
      gitDir: join(ctx.directory, 'repo', '.git'),
      commonDir: join(ctx.directory, 'repo', '.git'),
    },
    {
      env: { GIT_CONFIG_SYSTEM: join(ctx.directory, 'gitconfig') },
      home: join(ctx.directory, 'home'),
    },
    nodeHookFactsFiles,
    [],
  );

  expect(facts?.layerHooks).toStrictEqual({
    system: '/srv/shared-hooks',
    global: '/srv/user-hooks',
    repository: null,
  });

  expect(facts?.hooksDirectory).toBe('/srv/user-hooks');
});

test("it reads the system config from the session's relative GIT_CONFIG_SYSTEM at the worktree root", async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'repo', '.git'), { recursive: true });

  await writeFile(
    join(ctx.directory, 'repo', 'system.gitconfig'),
    '[core]\n\thooksPath = /srv/session-hooks\n',
  );

  const facts = await readHookFacts(
    {
      worktree: join(ctx.directory, 'repo'),
      gitDir: join(ctx.directory, 'repo', '.git'),
      commonDir: join(ctx.directory, 'repo', '.git'),
    },
    { env: { GIT_CONFIG_SYSTEM: 'system.gitconfig' }, home: join(ctx.directory, 'home') },
    nodeHookFactsFiles,
    [],
  );

  expect(facts?.layerHooks.system).toBe('/srv/session-hooks');
});

test.each(['1', 'true'])(
  "it reads no system config when the session's GIT_CONFIG_NOSYSTEM is %s",
  async (value) => {
    const ctx = await setupTest();

    await mkdir(join(ctx.directory, 'repo', '.git'), { recursive: true });
    await writeFile(join(ctx.directory, 'gitconfig'), '[core]\n\thooksPath = /srv/session-hooks\n');

    const facts = await readHookFacts(
      {
        worktree: join(ctx.directory, 'repo'),
        gitDir: join(ctx.directory, 'repo', '.git'),
        commonDir: join(ctx.directory, 'repo', '.git'),
      },
      {
        env: { GIT_CONFIG_NOSYSTEM: value, GIT_CONFIG_SYSTEM: join(ctx.directory, 'gitconfig') },
        home: join(ctx.directory, 'home'),
      },
      nodeHookFactsFiles,
      [],
    );

    expect(facts?.hooksDirectory).toBe(join(ctx.directory, 'repo', '.git', 'hooks'));
  },
);

test('it reads no hook facts from a system config with an includeIf', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'repo', '.git'), { recursive: true });

  await writeFile(
    join(ctx.directory, 'gitconfig'),
    '[includeIf "gitdir:/srv/"]\n\tpath = shared.gitconfig\n',
  );

  const facts = await readHookFacts(
    {
      worktree: join(ctx.directory, 'repo'),
      gitDir: join(ctx.directory, 'repo', '.git'),
      commonDir: join(ctx.directory, 'repo', '.git'),
    },
    {
      env: { GIT_CONFIG_SYSTEM: join(ctx.directory, 'gitconfig') },
      home: join(ctx.directory, 'home'),
    },
    nodeHookFactsFiles,
    [],
  );

  expect(facts).toBeNull();
});

test('it reads the hooks folder each git config file the caller names sets', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'repo', '.git'), { recursive: true });
  await writeFile(join(ctx.directory, 'repo', 'quick.gitconfig'), '[core]\n\thooksPath = checks\n');
  await writeFile(join(ctx.directory, 'plain.gitconfig'), '[user]\n\tname = robin\n');

  await writeFile(
    join(ctx.directory, 'repo', 'work.gitconfig'),
    '[includeIf "gitdir:/srv/"]\n\tpath = hooks.config\n',
  );

  const facts = await readHookFacts(
    {
      worktree: join(ctx.directory, 'repo'),
      gitDir: join(ctx.directory, 'repo', '.git'),
      commonDir: join(ctx.directory, 'repo', '.git'),
    },
    {
      env: { GIT_CONFIG_SYSTEM: join(ctx.directory, 'gitconfig') },
      home: join(ctx.directory, 'home'),
    },
    nodeHookFactsFiles,
    [
      'quick.gitconfig',
      join(ctx.directory, 'plain.gitconfig'),
      '',
      join(ctx.directory, 'missing.gitconfig'),
      'work.gitconfig',
    ],
  );

  expect(facts?.configFileHooks).toStrictEqual({
    [join(ctx.directory, 'repo', 'quick.gitconfig')]: join(ctx.directory, 'repo', 'checks'),
    [join(ctx.directory, 'plain.gitconfig')]: null,
    '': null,
    [join(ctx.directory, 'missing.gitconfig')]: null,
  });
});

test('it leaves out a named git config file that cannot be read, and keeps the other facts', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'repo', '.git'), { recursive: true });
  await mkdir(join(ctx.directory, 'folder.gitconfig'));

  const facts = await readHookFacts(
    {
      worktree: join(ctx.directory, 'repo'),
      gitDir: join(ctx.directory, 'repo', '.git'),
      commonDir: join(ctx.directory, 'repo', '.git'),
    },
    {
      env: { GIT_CONFIG_SYSTEM: join(ctx.directory, 'gitconfig') },
      home: join(ctx.directory, 'home'),
    },
    nodeHookFactsFiles,
    [join(ctx.directory, 'folder.gitconfig')],
  );

  expect(facts).toStrictEqual({
    worktree: join(ctx.directory, 'repo'),
    hooksDirectory: join(ctx.directory, 'repo', '.git', 'hooks'),
    defaultHooksDirectory: join(ctx.directory, 'repo', '.git', 'hooks'),
    lefthookConfig: null,
    layerHooks: { system: null, global: null, repository: null },
    configFileHooks: {},
  });
});

test('it leaves out a named git config file whose includes fan out past the read budget', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'repo', '.git'), { recursive: true });

  await Promise.all(
    Array.from({ length: 5 }, (_, level) =>
      writeFile(
        join(ctx.directory, `level-${level}.gitconfig`),
        `[include]\n\tpath = level-${level + 1}.gitconfig\n`.repeat(3),
      ),
    ),
  );

  await writeFile(
    join(ctx.directory, 'level-5.gitconfig'),
    '[core]\n\thooksPath = /srv/fan-out-hooks\n',
  );

  const facts = await readHookFacts(
    {
      worktree: join(ctx.directory, 'repo'),
      gitDir: join(ctx.directory, 'repo', '.git'),
      commonDir: join(ctx.directory, 'repo', '.git'),
    },
    {
      env: { GIT_CONFIG_SYSTEM: join(ctx.directory, 'gitconfig') },
      home: join(ctx.directory, 'home'),
    },
    nodeHookFactsFiles,
    [join(ctx.directory, 'level-0.gitconfig')],
  );

  expect(facts?.configFileHooks).toStrictEqual({});
});

test('it leaves out a named git config file whose includes hold more bytes than the read budget', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'repo', '.git'), { recursive: true });

  await Promise.all(
    Array.from({ length: 5 }, (_, part) =>
      writeFile(join(ctx.directory, `part-${part}.gitconfig`), `${'#'.repeat(1_000_000)}\n`),
    ),
  );

  await writeFile(
    join(ctx.directory, 'parts.gitconfig'),
    Array.from({ length: 5 }, (_, part) => `[include]\n\tpath = part-${part}.gitconfig\n`).join(''),
  );

  const facts = await readHookFacts(
    {
      worktree: join(ctx.directory, 'repo'),
      gitDir: join(ctx.directory, 'repo', '.git'),
      commonDir: join(ctx.directory, 'repo', '.git'),
    },
    {
      env: { GIT_CONFIG_SYSTEM: join(ctx.directory, 'gitconfig') },
      home: join(ctx.directory, 'home'),
    },
    nodeHookFactsFiles,
    [join(ctx.directory, 'parts.gitconfig')],
  );

  expect(facts?.configFileHooks).toStrictEqual({});
});

test('it holds the bytes of named git config files read in parallel to the read budget', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'repo', '.git'), { recursive: true });

  await Promise.all(
    Array.from({ length: 5 }, (_, part) =>
      writeFile(join(ctx.directory, `part-${part}.gitconfig`), `${'#'.repeat(999_999)}\n`),
    ),
  );

  const counting = buildCountingHookFactsFiles(nodeHookFactsFiles);

  const facts = await readHookFacts(
    {
      worktree: join(ctx.directory, 'repo'),
      gitDir: join(ctx.directory, 'repo', '.git'),
      commonDir: join(ctx.directory, 'repo', '.git'),
    },
    {
      env: { GIT_CONFIG_SYSTEM: join(ctx.directory, 'gitconfig') },
      home: join(ctx.directory, 'home'),
    },
    counting.files,
    Array.from({ length: 5 }, (_, part) => join(ctx.directory, `part-${part}.gitconfig`)),
  );

  expect(counting.readStats()).toStrictEqual({ peakReads: 1, bytesRead: 4_000_000 });

  expect(facts?.configFileHooks).toStrictEqual({
    [join(ctx.directory, 'part-0.gitconfig')]: null,
    [join(ctx.directory, 'part-1.gitconfig')]: null,
    [join(ctx.directory, 'part-2.gitconfig')]: null,
    [join(ctx.directory, 'part-3.gitconfig')]: null,
  });
});

test('it counts the read budget in UTF-8 bytes, not characters', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'repo', '.git'), { recursive: true });

  await Promise.all(
    Array.from({ length: 5 }, (_, part) =>
      writeFile(join(ctx.directory, `accent-${part}.gitconfig`), '#é\n'.repeat(250_000)),
    ),
  );

  const facts = await readHookFacts(
    {
      worktree: join(ctx.directory, 'repo'),
      gitDir: join(ctx.directory, 'repo', '.git'),
      commonDir: join(ctx.directory, 'repo', '.git'),
    },
    {
      env: { GIT_CONFIG_SYSTEM: join(ctx.directory, 'gitconfig') },
      home: join(ctx.directory, 'home'),
    },
    nodeHookFactsFiles,
    Array.from({ length: 5 }, (_, part) => join(ctx.directory, `accent-${part}.gitconfig`)),
  );

  expect(facts?.configFileHooks).toStrictEqual({
    [join(ctx.directory, 'accent-0.gitconfig')]: null,
    [join(ctx.directory, 'accent-1.gitconfig')]: null,
    [join(ctx.directory, 'accent-2.gitconfig')]: null,
    [join(ctx.directory, 'accent-3.gitconfig')]: null,
  });
});

test("it reads the user config from the session's GIT_CONFIG_GLOBAL in place of the home configs", async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'repo', '.git'), { recursive: true });
  await mkdir(join(ctx.directory, 'home'), { recursive: true });

  await writeFile(
    join(ctx.directory, 'home', '.gitconfig'),
    '[core]\n\thooksPath = /srv/user-hooks\n',
  );

  await writeFile(
    join(ctx.directory, 'repo', 'session.gitconfig'),
    '[core]\n\thooksPath = /srv/session-hooks\n',
  );

  const facts = await readHookFacts(
    {
      worktree: join(ctx.directory, 'repo'),
      gitDir: join(ctx.directory, 'repo', '.git'),
      commonDir: join(ctx.directory, 'repo', '.git'),
    },
    {
      env: {
        GIT_CONFIG_GLOBAL: 'session.gitconfig',
        GIT_CONFIG_SYSTEM: join(ctx.directory, 'gitconfig'),
      },
      home: join(ctx.directory, 'home'),
    },
    nodeHookFactsFiles,
    [],
  );

  expect(facts?.hooksDirectory).toBe('/srv/session-hooks');
});

test('it reads the hooks folder a named git config file sets on its section header line', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'repo', '.git'), { recursive: true });
  await writeFile(join(ctx.directory, 'quick.gitconfig'), '[core] hooksPath = /tmp/no-hooks\n');

  const facts = await readHookFacts(
    {
      worktree: join(ctx.directory, 'repo'),
      gitDir: join(ctx.directory, 'repo', '.git'),
      commonDir: join(ctx.directory, 'repo', '.git'),
    },
    {
      env: { GIT_CONFIG_SYSTEM: join(ctx.directory, 'gitconfig') },
      home: join(ctx.directory, 'home'),
    },
    nodeHookFactsFiles,
    [join(ctx.directory, 'quick.gitconfig')],
  );

  expect(facts?.configFileHooks).toStrictEqual({
    [join(ctx.directory, 'quick.gitconfig')]: '/tmp/no-hooks',
  });
});

test('it reads no hook facts from a worktree with its own config', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'repo', '.git', 'worktrees', 'feat'), { recursive: true });

  await writeFile(
    join(ctx.directory, 'repo', '.git', 'worktrees', 'feat', 'config.worktree'),
    '[core]\n\thooksPath = /srv/feat-hooks\n',
  );

  const facts = await readHookFacts(
    {
      worktree: join(ctx.directory, 'repo', '.worktrees', 'feat'),
      gitDir: join(ctx.directory, 'repo', '.git', 'worktrees', 'feat'),
      commonDir: join(ctx.directory, 'repo', '.git'),
    },
    {
      env: { GIT_CONFIG_SYSTEM: join(ctx.directory, 'gitconfig') },
      home: join(ctx.directory, 'home'),
    },
    nodeHookFactsFiles,
    [],
  );

  expect(facts).toBeNull();
});
