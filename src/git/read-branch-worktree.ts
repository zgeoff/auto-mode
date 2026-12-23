import { readFile, readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

// The linked worktree that has the branch checked out, as Git's own files list
// it; null when none has.
export async function readBranchWorktree(
  commonDir: string,
  branch: string,
): Promise<string | null> {
  const root = join(commonDir, 'worktrees');

  const names = await readdir(root).catch(() => []);

  for (const name of names) {
    const head = await readFile(join(root, name, 'HEAD'), 'utf8').catch(() => '');

    if (head.trim() === `ref: refs/heads/${branch}`) {
      const link = await readFile(join(root, name, 'gitdir'), 'utf8').catch(() => null);

      return link === null ? null : dirname(resolve(root, name, link.trim()));
    }
  }

  return null;
}
