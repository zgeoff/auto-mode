import { expect, test } from 'bun:test';
import { hasUnquotedGlob } from './has-unquoted-glob.ts';

test.each([
  ['a star', '*.env', true],
  ['a question mark', 'a?.txt', true],
  ['a bracket', 'a[12].txt', true],
  ['a brace list', '{a,b}.txt', true],
  ['a star after a quoted part', "'a b'*", true],
  ['a plain name', 'notes.txt', false],
  ['a single-quoted star', "'*.env'", false],
  ['a double-quoted star', '"*.env"', false],
  ['an escaped star', String.raw`\*.env`, false],
  ['an ANSI-C quoted star', "$'*.env'", false],
])('#hasUnquotedGlob reads %s as %p', (_name, raw, expected) => {
  expect(hasUnquotedGlob(raw)).toBe(expected);
});
