import { runCapped } from '../process/run-capped.ts';
import type { CappedRunResult } from '../process/run-capped.ts';

export interface GitRunOptions {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly signal: Readonly<AbortSignal>;
  readonly input?: string | undefined;
  readonly command?: readonly [string, ...string[]] | undefined;
}

const MAX_OUTPUT_BYTES = 65_536;

export function runGit(
  directory: string,
  args: readonly string[],
  options: Readonly<GitRunOptions>,
): Promise<CappedRunResult> {
  const [file, ...prefix] = options.command ?? ['git'];

  // A repo can carry a folder that Git would open as a repository of its own,
  // with a config that names a program to run.
  const safety = ['-c', 'safe.bareRepository=explicit', '-c', 'core.fsmonitor=false'];

  return runCapped(file, [...prefix, ...safety, '-C', directory, ...args], {
    signal: options.signal,
    maxOutputBytes: MAX_OUTPUT_BYTES,
    input: options.input,
    env: {
      ...(options.env['PATH'] === undefined ? {} : { PATH: options.env['PATH'] }),
      ...(options.env['HOME'] === undefined ? {} : { HOME: options.env['HOME'] }),
      ...(options.env['XDG_CONFIG_HOME'] === undefined
        ? {}
        : { XDG_CONFIG_HOME: options.env['XDG_CONFIG_HOME'] }),
      GIT_OPTIONAL_LOCKS: '0',
    },
  });
}
