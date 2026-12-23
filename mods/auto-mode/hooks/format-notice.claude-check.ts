import { expect, test } from 'claude-code/testing';
import { formatNotice } from './format-notice.ts';

test('it tells the person the file, the line and the heading to write', () => {
  expect(
    formatNotice({
      notice: 'mistyped-rules-heading',
      path: '/policy/rules.md',
      line: 4,
      headings: ['## HARD BLOCK rules'],
    }),
  ).toBe(
    'can\'t judge calls, so Claude Code asks you. Line 4 of /policy/rules.md has a mistyped heading. Write "## HARD BLOCK rules" there.',
  );
});

test('it offers each heading that may be the right one', () => {
  expect(
    formatNotice({
      notice: 'mistyped-rules-heading',
      path: '/policy/rules.md',
      line: 4,
      headings: ['## HARD BLOCK rules', '## SOFT BLOCK rules', '## ALLOW exceptions'],
    }),
  ).toContain(
    'Write "## HARD BLOCK rules" or "## SOFT BLOCK rules" or "## ALLOW exceptions" there.',
  );
});
