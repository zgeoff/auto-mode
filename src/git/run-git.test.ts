import { expect, test } from 'bun:test';
import { runGit } from './run-git.ts';

test('it keeps Git from opening an embedded bare repository and from running a monitor program', async () => {
  const result = await runGit('/work', ['ls-files'], {
    env: {},
    signal: AbortSignal.timeout(10_000),
    command: ['/bin/sh', '-c', 'printf "%s " "$@"', 'git'],
  });

  expect(result).toStrictEqual({
    exitCode: 0,
    stdout: '-c safe.bareRepository=explicit -c core.fsmonitor=false -C /work ls-files ',
    stopped: false,
    failedToStart: false,
  });
});

test('it gives Git only the variables that find its program and its config', async () => {
  const result = await runGit('/work', [], {
    env: { PATH: '/usr/bin:/bin', HOME: '/home/dev', GIT_DIR: '/elsewhere' },
    signal: AbortSignal.timeout(10_000),
    command: ['/bin/sh', '-c', 'echo "$HOME $GIT_OPTIONAL_LOCKS [$GIT_DIR]"', 'git'],
  });

  expect(result.stdout).toBe('/home/dev 0 []\n');
});
