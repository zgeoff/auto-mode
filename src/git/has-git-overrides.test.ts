import { expect, test } from 'bun:test';
import { hasGitOverrides } from './has-git-overrides.ts';

test.each([['GIT_DIR'], ['GIT_WORK_TREE'], ['GIT_COMMON_DIR']])('it finds %s', (name) => {
  expect(hasGitOverrides({ [name]: '/elsewhere' })).toBeTrue();
});

test('it finds no override in an environment without one', () => {
  expect(hasGitOverrides({ PATH: '/bin' })).toBeFalse();
});
