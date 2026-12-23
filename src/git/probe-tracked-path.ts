import { basename, dirname, join } from 'node:path';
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
  if (hasGitOverrides(options.env)) {
    return true;
  }

  const isCheckout = await probeEntry(join(path, '.git'));

  if (isCheckout) {
    return true;
  }

  const entry = await readGitEntry(dirname(path));

  if (entry === null) {
    return false;
  }

  const result = await runGit(
    dirname(path),
    ['ls-files', '-z', '--', `./${basename(path)}`],
    options,
  );

  return result.exitCode !== 0 || result.stopped || result.stdout !== '';
}
