import { dirname, join, relative } from 'node:path';
import { hasGitOverrides } from './has-git-overrides.ts';
import { probeEntry } from './probe-entry.ts';
import { readGitEntry } from './read-git-entry.ts';
import { runGit } from './run-git.ts';
import type { GitRunOptions } from './run-git.ts';

// Whether Git tracks the path or a file under it. The path's folder has to be a
// real path. An answer that Git can't give counts as tracked.
export async function probeTrackedPath(
  path: string,
  options: Readonly<Omit<GitRunOptions, 'input'>>,
): Promise<boolean> {
  if (hasGitOverrides(options.env) || options.env['GIT_INDEX_FILE'] !== undefined) {
    return true;
  }

  const isCheckout = await probeEntry(join(path, '.git'));

  if (isCheckout) {
    return true;
  }

  // A checkout can sit inside another one that tracks the same files.
  let entry = await readGitEntry(dirname(path));

  while (entry !== null) {
    const isTracked = await probeIndexedPath(entry.directory, path, options);

    if (isTracked) {
      return true;
    }

    const outer = dirname(entry.directory);

    entry = outer === entry.directory ? null : await readGitEntry(outer);
  }

  return false;
}

async function probeIndexedPath(
  worktree: string,
  path: string,
  options: Readonly<Omit<GitRunOptions, 'input'>>,
): Promise<boolean> {
  // On a disk that ignores case, a removal of `build` also takes `Build`.
  const pathspec = `:(top,literal,icase)${relative(worktree, path)}`;

  const result = await runGit(worktree, ['ls-files', '-z', '--', pathspec], options);

  return result.exitCode !== 0 || result.stopped || result.stdout !== '';
}
