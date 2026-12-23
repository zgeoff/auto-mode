import { expect, test } from 'bun:test';
import { MistypedHeadingError } from './mistyped-heading-error.ts';

test('it names the file, the line, the heading as written and each right heading', () => {
  const heading = {
    line: 4,
    written: '## Rules',
    expected: ['## HARD BLOCK rules', '## SOFT BLOCK rules'],
  } as const;

  const error = new MistypedHeadingError('/policy/rules.md', heading);

  expect(error).toBeInstanceOf(Error);

  expect(error).toMatchObject({
    name: 'MistypedHeadingError',
    path: '/policy/rules.md',
    heading,
    message:
      '/policy/rules.md line 4 has the heading "## Rules", so the rules under it would be ignored; write "## HARD BLOCK rules" or "## SOFT BLOCK rules"',
  });
});
