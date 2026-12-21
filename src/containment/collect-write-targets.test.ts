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
    'a copy into a directory named by -t',
    { tool: 'Bash', cwd: '/work', input: { command: 'cp sample.txt -t configs' } },
    [{ written: 'configs/sample.txt', path: '/work/configs/sample.txt' }],
  ],
  [
    'a move into a directory with a trailing slash',
    { tool: 'Bash', cwd: '/work', input: { command: 'mv a.txt b.txt out/' } },
    [
      { written: 'out/a.txt', path: '/work/out/a.txt' },
      { written: 'out/b.txt', path: '/work/out/b.txt' },
      { written: 'a.txt', path: '/work/a.txt' },
      { written: 'b.txt', path: '/work/b.txt' },
    ],
  ],
  [
    'a redirect to a single-quoted HOME path',
    { tool: 'Bash', cwd: '/work', input: { command: "echo x > '$HOME/demo.txt'" } },
    [{ written: '$HOME/demo.txt', path: '/work/$HOME/demo.txt' }],
  ],
  [
    'a redirect to a double-quoted HOME path',
    { tool: 'Bash', cwd: '/work', input: { command: 'echo x > "$HOME/demo.txt"' } },
    [{ written: '$HOME/demo.txt', path: '/home/dev/demo.txt' }],
  ],
  [
    'a redirect to a glob',
    { tool: 'Bash', cwd: '/work', input: { command: 'echo x > *.env' } },
    [{ written: '*.env', path: null }],
  ],
  [
    'a copy destination that a glob names',
    { tool: 'Bash', cwd: '/work', input: { command: 'cp a.txt *.env' } },
    [{ written: '*.env', path: null }],
  ],
  [
    'a copy that a fixed xargs command runs',
    {
      tool: 'Bash',
      cwd: '/work',
      input: { command: 'printf sample | xargs -I{} cp sample.txt /elsewhere/sample.txt' },
    },
    [{ written: '/elsewhere/sample.txt', path: '/elsewhere/sample.txt' }],
  ],
  [
    'a copy that a xargs command with the token runs',
    {
      tool: 'Bash',
      cwd: '/work',
      input: { command: 'printf sample | xargs -I{} cp sample.txt /elsewhere/{}' },
    },
    [],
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
  [
    'a copy into a single-quoted HOME directory named by -t',
    { tool: 'Bash', cwd: '/work', input: { command: "cp a.txt -t '$HOME'" } },
    [{ written: '$HOME/a.txt', path: '/work/$HOME/a.txt' }],
  ],
  [
    'a copy into a directory of a source the shell expands',
    { tool: 'Bash', cwd: '/work', input: { command: 'cp "$SOURCE" -t out' } },
    [{ written: 'out/$SOURCE', path: null }],
  ],
])('it collects the targets of %s', (_name, action, expected) => {
  expect(collectWriteTargets(action, '/home/dev')).toStrictEqual(expected);
});
