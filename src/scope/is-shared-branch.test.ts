import { expect, test } from 'bun:test';
import { isSharedBranch } from './is-shared-branch.ts';

test.each([
  ['trunk', { defaultBranch: 'trunk' }, true],
  ['main', { defaultBranch: 'trunk' }, false],
  ['main', { defaultBranch: null }, true],
  ['release/2.0', { defaultBranch: 'trunk', protectedBranches: ['release/*'] }, true],
  ['feat/x', { defaultBranch: null, protectedBranches: ['release/*'] }, false],
])('it reads %s given %j as shared: %p', (branch, facts, expected) => {
  expect(isSharedBranch(branch, facts)).toBe(expected);
});
