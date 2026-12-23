import { expect, test } from 'bun:test';
import { findMistypedTierHeading } from './find-mistyped-tier-heading.ts';

test.each([
  ['## Hard block rules', '## HARD BLOCK rules'],
  ['## HARD BLOCK Rules', '## HARD BLOCK rules'],
  ['## HARD BLOCKS', '## HARD BLOCK rules'],
  ['## Hard rules', '## HARD BLOCK rules'],
  ['### HARD BLOCK rules', '## HARD BLOCK rules'],
  ['# HARD BLOCK rules', '## HARD BLOCK rules'],
  ['##HARD BLOCK rules', '## HARD BLOCK rules'],
  ['## Soft-block rules', '## SOFT BLOCK rules'],
  ['### Soft deny:', '## SOFT BLOCK rules'],
])('it finds %s and gives the right heading', (written, expected) => {
  expect(findMistypedTierHeading(`Notes.\n\n${written}\n\n### A rule\n`)).toStrictEqual({
    line: 3,
    written,
    expected,
  });
});

test.each([
  '## HARD BLOCK rules',
  '## SOFT BLOCK rules',
  '## HARD BLOCK rules for this project',
  '## ALLOW exceptions',
  '### Hard Reset',
  '### Soft Blocked Domains',
  '# hard reset the board',
  'A hard block needs no consent.',
])('it finds nothing wrong with %s', (line) => {
  expect(findMistypedTierHeading(`${line}\n`)).toBeNull();
});
