import { toRepositorySlug } from '../git/to-repository-slug.ts';
import type { OwnedScope } from '../scope/types.ts';

// `gh --repo` takes `owner/name` or `host/owner/name`. Without it, gh picks one
// of the checkout's remotes. A string selects a pull request by its head branch.
export function isOwnedPullRequest(
  selector: number | string,
  repo: string | undefined,
  scope: Readonly<OwnedScope>,
): boolean {
  const wanted = repo?.toLowerCase().replace(/\.git$/u, '');

  const slugs = new Set(scope.remotes.map((remote) => toRepositorySlug(remote.url)));

  return scope.pullRequests.some(
    (pull) =>
      (typeof selector === 'number' ? pull.number : pull.head) === selector &&
      (wanted === undefined
        ? slugs.size === 1 && slugs.has(pull.repository)
        : pull.repository === wanted || pull.repository.endsWith(`/${wanted}`)),
  );
}
