import { lstat } from 'node:fs/promises';

const ABSENT_CODES = new Set(['ENOENT', 'ENOTDIR']);

// Whether the path itself is a symbolic link. A path that can't be read for
// another reason than its absence throws.
export async function probeLink(path: string): Promise<boolean> {
  try {
    const entry = await lstat(path);

    return entry.isSymbolicLink();
  } catch (error) {
    if (error instanceof Error && 'code' in error && ABSENT_CODES.has(String(error.code))) {
      return false;
    }

    throw error;
  }
}
