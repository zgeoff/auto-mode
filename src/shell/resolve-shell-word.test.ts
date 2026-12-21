import { expect, test } from 'bun:test';
import { resolveShellWord } from './resolve-shell-word.ts';

test.each([
  ['a relative name', { value: 'a.txt', raw: 'a.txt' }, '/work/a.txt'],
  ['an unquoted home path', { value: '~/a.txt', raw: '~/a.txt' }, '/home/demo/a.txt'],
  ['an unquoted HOME variable', { value: '$HOME/a.txt', raw: '$HOME/a.txt' }, '/home/demo/a.txt'],
  [
    'a double-quoted HOME variable',
    { value: '$HOME/a.txt', raw: '"$HOME/a.txt"' },
    '/home/demo/a.txt',
  ],
  [
    'a single-quoted HOME variable',
    { value: '$HOME/a.txt', raw: "'$HOME/a.txt'" },
    '/work/$HOME/a.txt',
  ],
  ['a quoted tilde', { value: '~/a.txt', raw: "'~/a.txt'" }, '/work/~/a.txt'],
  ['an unquoted glob', { value: '*.env', raw: '*.env' }, null],
  ['a quoted star', { value: '*.env', raw: "'*.env'" }, '/work/*.env'],
  ['another variable', { value: '$TARGET', raw: '$TARGET' }, null],
  ['a double-quoted other variable', { value: '$TARGET/a', raw: '"$TARGET/a"' }, null],
  ['an empty word', { value: '', raw: "''" }, null],
])('it resolves %s', (_name, word, expected) => {
  expect(resolveShellWord('/work', word, '/home/demo')).toBe(expected);
});

test('it resolves a relative word to null without a directory', () => {
  expect(resolveShellWord(null, { value: 'a.txt', raw: 'a.txt' }, '/home/demo')).toBeNull();
});
