import { readDenialGuidance } from './read-denial-guidance.ts';

export async function tryReadDenialGuidance(): Promise<string | null> {
  try {
    return await readDenialGuidance();
  } catch {
    return null;
  }
}
