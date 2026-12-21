import { expect, test } from 'bun:test';
import { collectProgramTargets } from './collect-program-targets.ts';

test.each([
  ['cp', ['a.txt', 'b.txt'], [{ directory: '/work', target: 'b.txt' }]],
  ['git', ['-C', 'sub', 'restore', 'x.txt'], []],
  ['curl', ['-d', 'x', 'https://example.com'], []],
  ['unknown-program', ['a'], []],
])('it collects the written paths of %s', (name, args, expected) => {
  expect(
    collectProgramTargets(name, args, { directory: '/work', home: '/home/dev' }),
  ).toStrictEqual(expected);
});
