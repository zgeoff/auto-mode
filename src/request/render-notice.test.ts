import { expect, test } from 'bun:test';
import { MistypedHeadingError } from '../policy/mistyped-heading-error.ts';
import { renderNotice } from './render-notice.ts';

test('it renders the file, the line and the right headings without the heading as written', () => {
  const error = new MistypedHeadingError('/policy/rules.md', {
    line: 4,
    written: '## Hard block rules',
    expected: ['## HARD BLOCK rules'],
  });

  expect(JSON.parse(renderNotice(error))).toStrictEqual({
    notice: 'mistyped-rules-heading',
    path: '/policy/rules.md',
    line: 4,
    headings: ['## HARD BLOCK rules'],
  });
});
