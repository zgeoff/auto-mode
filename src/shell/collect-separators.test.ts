import { expect, test } from 'bun:test';
import { collectSeparators } from './collect-separators.ts';

test.each([
  ['ls', [[], []]],
  ['a && b | c', [[], ['&&'], ['|'], []]],
  ['a &&\n b; ', [[], ['&&', '\n'], [';']]],
  ['a |& b', [[], ['|', '&'], []]],
  ['a "x | y" # z; w', [[], []]],
  ['', [[]]],
])('it lists the separators around each segment of %j', (command, expected) => {
  expect(collectSeparators(command)).toStrictEqual(expected);
});
