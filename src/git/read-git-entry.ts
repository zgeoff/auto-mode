import { dirname, join, parse } from 'node:path';
import { probeEntry } from './probe-entry.ts';

export async function readGitEntry(
  start: string,
  stopDir: string = parse(start).root,
): Promise<{ readonly directory: string; readonly gitPath: string } | null> {
  for (let directory = start; ; directory = dirname(directory)) {
    const gitPath = join(directory, '.git');

    const isPresent = await probeEntry(gitPath);

    if (isPresent) {
      return { directory, gitPath };
    }

    if (dirname(directory) === directory || directory === stopDir) {
      return null;
    }
  }
}
