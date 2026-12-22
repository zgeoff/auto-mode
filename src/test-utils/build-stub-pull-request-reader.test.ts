import { expect, test } from 'bun:test';
import { buildStubPullRequestReader } from './build-stub-pull-request-reader.ts';

test('it reads the head and creation time of a pull request the forge holds', async () => {
  const forge = buildStubPullRequestReader([
    { repository: 'github.com/dev/app', number: 12, head: 'feat/x', createdAt: 1000 },
  ]);

  await expect(forge.readPullRequest('github.com/dev/app', 12)).resolves.toStrictEqual({
    head: 'feat/x',
    createdAt: 1000,
  });
});

test('it reads nothing for a number the forge does not hold', async () => {
  const forge = buildStubPullRequestReader([
    { repository: 'github.com/dev/app', number: 12, head: 'feat/x', createdAt: 1000 },
  ]);

  await expect(forge.readPullRequest('github.com/dev/app', 13)).resolves.toBeNull();
});

test('it reads nothing for the same number in another repository', async () => {
  const forge = buildStubPullRequestReader([
    { repository: 'github.com/dev/app', number: 12, head: 'feat/x', createdAt: 1000 },
  ]);

  await expect(forge.readPullRequest('github.com/someone/app', 12)).resolves.toBeNull();
});
