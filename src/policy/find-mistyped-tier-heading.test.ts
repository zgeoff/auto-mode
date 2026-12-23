import { expect, test } from 'bun:test';
import type { TierHeading } from '../../mods/auto-mode/contract/types.ts';
import { findMistypedTierHeading } from './find-mistyped-tier-heading.ts';

test.each<[string, TierHeading]>([
  ['## Hard block rules', '## HARD BLOCK rules'],
  ['## HARD BLOCK Rules', '## HARD BLOCK rules'],
  ['## HARD_BLOCK rules', '## HARD BLOCK rules'],
  ['## HARD BLOCKS', '## HARD BLOCK rules'],
  ['## Hard rules', '## HARD BLOCK rules'],
  ['### HARD BLOCK rules', '## HARD BLOCK rules'],
  ['# HARD BLOCK rules', '## HARD BLOCK rules'],
  ['##HARD BLOCK rules', '## HARD BLOCK rules'],
  ['## Soft-block rules', '## SOFT BLOCK rules'],
  ['### Soft deny:', '## SOFT BLOCK rules'],
])('it finds %s and gives the right heading', (written, expected) => {
  expect(findMistypedTierHeading(`\nNotes.\n\n${written}\n\n### A rule\n`)).toStrictEqual({
    line: 4,
    written,
    expected: [expected],
  });
});

test.each([
  '## HADR BLOCK rules',
  '## BLOCK rules',
  '## Rules',
  '## ALOW exceptions',
  '## Allow notes',
])(
  'it finds rules under %s, which names no tier, and gives each heading that may be meant',
  (written) => {
    expect(
      findMistypedTierHeading(`## SOFT BLOCK rules\n### One\n${written}\n### Two\n`),
    ).toStrictEqual({
      line: 3,
      written,
      expected: ['## HARD BLOCK rules', '## SOFT BLOCK rules', '## ALLOW exceptions'],
    });
  },
);

test('it reads a line that ends in a bare carriage return', () => {
  expect(findMistypedTierHeading('## SOFT BLOCK rules\r### One\r## Rules\r### Two')).toStrictEqual({
    line: 3,
    written: '## Rules',
    expected: ['## HARD BLOCK rules', '## SOFT BLOCK rules', '## ALLOW exceptions'],
  });
});

test('it finds a rule above every tier heading', () => {
  expect(findMistypedTierHeading('### One\n\n## SOFT BLOCK rules\n### Two\n')).toStrictEqual({
    line: 1,
    written: '### One',
    expected: ['## HARD BLOCK rules', '## SOFT BLOCK rules', '## ALLOW exceptions'],
  });
});

test.each([
  '   ## HARD BLOCK rules\n### One',
  '## HARD BLOCK rules for this project\n### One',
  '## HARD BLOCK rules\n### Soft Deny\n### Hard Reset\n### Soft Blocked Domains',
  '## SOFT BLOCK rules\n### One\n## ALLOW exceptions\n### Two',
  '## SOFT BLOCK rules\n### One\n## Notes\nA hard block needs no consent.',
])('it finds nothing wrong with %j', (rules) => {
  expect(findMistypedTierHeading(`${rules}\n`)).toBeNull();
});

test('it counts the lines of a file that ends them with carriage returns alone', () => {
  expect(findMistypedTierHeading('\r\r## Hard block rules\r\r### A rule\r')).toStrictEqual({
    line: 3,
    written: '## Hard block rules',
    expected: ['## HARD BLOCK rules'],
  });
});
