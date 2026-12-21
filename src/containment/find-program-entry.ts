import type { ProgramEntry } from './program-table.ts';

export function findProgramEntry(
  entries: Readonly<Record<string, ProgramEntry>> | undefined,
  name: string,
): ProgramEntry | undefined {
  return entries !== undefined && Object.hasOwn(entries, name) ? entries[name] : undefined;
}
