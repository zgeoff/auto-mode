import { runCapped } from '../process/run-capped.ts';

export interface IgnoredPathsOptions {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly signal: Readonly<AbortSignal>;
  readonly command?: readonly [string, ...string[]];
}

const MAX_OUTPUT_BYTES = 65_536;

// The paths among `paths`, relative to the worktree, that Git ignores; null when
// Git did not answer.
export async function readIgnoredPaths(
  worktree: string,
  paths: readonly string[],
  options: Readonly<IgnoredPathsOptions>,
): Promise<Set<string> | null> {
  const [file, ...prefix] = options.command ?? ['git'];

  const result = await runCapped(
    file,
    [...prefix, '-C', worktree, 'check-ignore', '-z', '--stdin'],
    {
      signal: options.signal,
      maxOutputBytes: MAX_OUTPUT_BYTES,
      input: paths.map((path) => `${path}\0`).join(''),
      env: {
        ...(options.env['PATH'] === undefined ? {} : { PATH: options.env['PATH'] }),
        ...(options.env['HOME'] === undefined ? {} : { HOME: options.env['HOME'] }),
        ...(options.env['XDG_CONFIG_HOME'] === undefined
          ? {}
          : { XDG_CONFIG_HOME: options.env['XDG_CONFIG_HOME'] }),
        GIT_OPTIONAL_LOCKS: '0',
      },
    },
  );

  // Exit 1 means that no path is ignored; any other failure is no answer.
  if (result.stopped || result.failedToStart || (result.exitCode !== 0 && result.exitCode !== 1)) {
    return null;
  }

  return new Set(result.stdout.split('\0').filter((path) => path !== ''));
}
