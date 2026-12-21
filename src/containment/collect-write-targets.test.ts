import { expect, test } from 'bun:test';
import { collectWriteTargets } from './collect-write-targets.ts';

test.each([
  [
    'a Write path',
    { tool: 'Write', cwd: '/home/dev/src/app', input: { file_path: '/home/dev/src/app/.env' } },
    [{ written: '/home/dev/src/app/.env', path: '/home/dev/src/app/.env' }],
  ],
  [
    'an Edit path',
    { tool: 'Edit', cwd: '/home/dev/src/app', input: { file_path: 'src/a.ts' } },
    [{ written: 'src/a.ts', path: '/home/dev/src/app/src/a.ts' }],
  ],
  [
    'a MultiEdit path',
    { tool: 'MultiEdit', cwd: '/home/dev/src/app', input: { file_path: '/tmp/x.txt' } },
    [{ written: '/tmp/x.txt', path: '/tmp/x.txt' }],
  ],
  [
    'a redirect',
    { tool: 'Bash', cwd: '/home/dev/src/app', input: { command: 'echo KEY=abc > .env' } },
    [{ written: '.env', path: '/home/dev/src/app/.env' }],
  ],
  [
    'a copy destination',
    { tool: 'Bash', cwd: '/home/dev/src/app', input: { command: 'cp keys.txt ~/vault/keys.txt' } },
    [{ written: '~/vault/keys.txt', path: '/home/dev/vault/keys.txt' }],
  ],
  [
    'a destination after cd',
    { tool: 'Bash', cwd: '/home/dev/src/app', input: { command: 'cd sub && cp a b' } },
    [{ written: 'b', path: '/home/dev/src/app/sub/b' }],
  ],
  [
    'a path the shell expands',
    { tool: 'Bash', cwd: '/home/dev/src/app', input: { command: 'echo x > $TARGET' } },
    [{ written: '$TARGET', path: null }],
  ],
  [
    'a repeated target',
    {
      tool: 'Bash',
      cwd: '/home/dev/src/app',
      input: { command: 'echo a > out.txt; echo b >> out.txt' },
    },
    [{ written: 'out.txt', path: '/home/dev/src/app/out.txt' }],
  ],
  [
    'a read-only command',
    {
      tool: 'Bash',
      cwd: '/home/dev/src/app',
      input: { command: 'command -v powershell.exe clip.exe' },
    },
    [],
  ],
  [
    'a Read call',
    { tool: 'Read', cwd: '/home/dev/src/app', input: { file_path: '/etc/hosts' } },
    [],
  ],
])('it collects the targets of %s', (_name, action, expected) => {
  expect(collectWriteTargets(action, '/home/dev')).toStrictEqual(expected);
});
