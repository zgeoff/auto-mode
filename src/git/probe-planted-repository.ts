import { realpath } from 'node:fs/promises';
import { dirname, isAbsolute, join } from 'node:path';
import { probeEntry } from './probe-entry.ts';
import { readGitEntry } from './read-git-entry.ts';

// Git opens a folder laid out as a bare repository even inside a checkout. A
// clone can carry one, and its config names programs that Git runs. A folder
// that can't be read counts as one.
export async function probePlantedRepository(
  start: string,
  directoryChanges: readonly string[],
): Promise<boolean> {
  try {
    let directory = await realpath(start);

    for (const change of directoryChanges) {
      // Joining as text keeps `link/..` for the file system to resolve, as Git does.
      const next = isAbsolute(change) ? change : `${directory}/${change}`;

      directory = await realpath(next);
    }

    const entry = await readGitEntry(directory);

    for (let current = directory; current !== entry?.directory; current = dirname(current)) {
      const hasHead = await probeEntry(join(current, 'HEAD'));

      if (hasHead) {
        return true;
      }

      if (dirname(current) === current) {
        return false;
      }
    }

    return false;
  } catch {
    return true;
  }
}
