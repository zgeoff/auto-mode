import { runGit } from './run-git.ts';

export interface IgnoredPathsOptions {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly signal: Readonly<AbortSignal>;
  readonly command?: readonly [string, ...string[]];
}

// The paths among `paths`, relative to the worktree, that Git ignores; null when
// Git did not answer.
export async function readIgnoredPaths(
  worktree: string,
  paths: readonly string[],
  options: Readonly<IgnoredPathsOptions>,
): Promise<Set<string> | null> {
  const result = await runGit(worktree, ['check-ignore', '-z', '--stdin'], {
    ...options,
    input: paths.map((path) => `${path}\0`).join(''),
  });

  // Exit 1 means that no path is ignored; any other failure is no answer.
  if (result.stopped || result.failedToStart || (result.exitCode !== 0 && result.exitCode !== 1)) {
    return null;
  }

  return new Set(result.stdout.split('\0').filter((path) => path !== ''));
}
