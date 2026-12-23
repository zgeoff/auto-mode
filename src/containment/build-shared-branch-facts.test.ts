import { expect, test } from 'bun:test';
import { buildSharedBranchFacts } from './build-shared-branch-facts.ts';

test('it joins the default branch of the checkout with the protected branches of the config', () => {
  expect(
    buildSharedBranchFacts(
      {
        cwd: '/repo',
        checkout: null,
        head: { branch: 'feat', defaultBranch: 'trunk' },
        remotes: [],
      },
      { protectedBranches: ['release/*'] },
    ),
  ).toStrictEqual({ defaultBranch: 'trunk', protectedBranches: ['release/*'] });
});

test('it knows no default branch without a checkout', () => {
  expect(buildSharedBranchFacts(null, {})).toStrictEqual({
    defaultBranch: null,
    protectedBranches: undefined,
  });
});
