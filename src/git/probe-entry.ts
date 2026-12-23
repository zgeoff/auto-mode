import { lstat } from 'node:fs/promises';

const ABSENT_CODES = new Set(['ENOENT', 'ENOTDIR']);

// A path that can't be read for another reason than its absence counts as there.
export async function probeEntry(path: string): Promise<boolean> {
  try {
    await lstat(path);

    return true;
  } catch (error) {
    return !(error instanceof Error && 'code' in error && ABSENT_CODES.has(String(error.code)));
  }
}
