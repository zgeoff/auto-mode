import { expect, test } from 'bun:test';
import { collectShellCommands } from './collect-shell-commands.ts';

test('it reads each segment with the directory it runs in and the files it writes', () => {
  expect(
    collectShellCommands('cd app && make > build.log 2>&1; cd && ls', '/w', '/home/dev'),
  ).toStrictEqual([
    {
      words: ['cd', 'app'],
      rawWords: ['cd', 'app'],
      directory: '/w',
      writeTargets: [],
      rawWriteTargets: [],
    },
    {
      words: ['make'],
      rawWords: ['make'],
      directory: '/w/app',
      writeTargets: ['build.log'],
      rawWriteTargets: ['build.log'],
    },
    {
      words: ['cd'],
      rawWords: ['cd'],
      directory: '/w/app',
      writeTargets: [],
      rawWriteTargets: [],
    },
    {
      words: ['ls'],
      rawWords: ['ls'],
      directory: '/home/dev',
      writeTargets: [],
      rawWriteTargets: [],
    },
  ]);
});

test('it leaves the directory unknown after a cd in a command with a pipe', () => {
  expect(collectShellCommands('cd app | cat; rm x', '/w', '/home/dev')).toStrictEqual([
    {
      words: ['cd', 'app'],
      rawWords: ['cd', 'app'],
      directory: '/w',
      writeTargets: [],
      rawWriteTargets: [],
    },
    {
      words: ['cat'],
      rawWords: ['cat'],
      directory: null,
      writeTargets: [],
      rawWriteTargets: [],
    },
    {
      words: ['rm', 'x'],
      rawWords: ['rm', 'x'],
      directory: null,
      writeTargets: [],
      rawWriteTargets: [],
    },
  ]);
});

test('it keeps the directory after a cd when the only pipe sits inside quotes', () => {
  expect(collectShellCommands('cd app && echo "a|b"', '/w', '/home/dev')).toStrictEqual([
    {
      words: ['cd', 'app'],
      rawWords: ['cd', 'app'],
      directory: '/w',
      writeTargets: [],
      rawWriteTargets: [],
    },
    {
      words: ['echo', 'a|b'],
      rawWords: ['echo', '"a|b"'],
      directory: '/w/app',
      writeTargets: [],
      rawWriteTargets: [],
    },
  ]);
});

test('it leaves the directory unknown after a cd into a variable', () => {
  expect(collectShellCommands('cd "$TARGET" && rm x', '/w', '/home/dev')).toStrictEqual([
    {
      words: ['cd', '$TARGET'],
      rawWords: ['cd', '"$TARGET"'],
      directory: '/w',
      writeTargets: [],
      rawWriteTargets: [],
    },
    {
      words: ['rm', 'x'],
      rawWords: ['rm', 'x'],
      directory: null,
      writeTargets: [],
      rawWriteTargets: [],
    },
  ]);
});

test('it reads no file written by a duplication or an input redirection', () => {
  expect(collectShellCommands('cmd >&2 < in.txt 2>&1', '/w', '/home/dev')).toStrictEqual([
    {
      words: ['cmd'],
      rawWords: ['cmd'],
      directory: '/w',
      writeTargets: [],
      rawWriteTargets: [],
    },
  ]);
});

test.each([
  ['an appending redirection', 'echo hi >> out.txt', 'out.txt'],
  ['a clobbering redirection', 'echo hi >| out.txt', 'out.txt'],
  ['a numbered redirection', 'echo hi 1> out.txt', 'out.txt'],
  ['a redirection of both streams', 'echo hi &> out.txt', 'out.txt'],
  ['a quoted target', `echo hi > "out.txt"`, '"out.txt"'],
])('it reads the file %s writes', (_label, command, expectedRaw) => {
  expect(collectShellCommands(command, '/w', '/home/dev')).toStrictEqual([
    {
      words: ['echo', 'hi'],
      rawWords: ['echo', 'hi'],
      directory: '/w',
      writeTargets: ['out.txt'],
      rawWriteTargets: [expectedRaw],
    },
  ]);
});
