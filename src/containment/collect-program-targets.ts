import { collectAppliedRules } from './collect-applied-rules.ts';
import { collectRuleTargets } from './collect-rule-targets.ts';
import { findProgramEntry } from './find-program-entry.ts';
import { PROGRAM_TABLE } from './program-table.ts';
import type { ProgramEntry } from './program-table.ts';

export interface ProgramTarget {
  readonly directory: string | null;
  readonly target: string;
}

// The files a program call writes, as the table names them: the paths of each
// rule that applies, whether or not they are in scope.
export function collectProgramTargets(
  name: string,
  args: readonly string[],
  context: Readonly<{ directory: string | null; home: string }>,
  table: Readonly<Record<string, ProgramEntry>> = PROGRAM_TABLE,
): ProgramTarget[] {
  const entry = findProgramEntry(table, name);

  if (entry === undefined) {
    return [];
  }

  return collectAppliedRules(
    { entry, command: [name], words: args },
    { ...context, call: [name, ...args] },
  )
    .filter(
      (applied) => (applied.rule.role ?? 'path') === 'path' && applied.rule.directory !== true,
    )
    .flatMap((applied) =>
      collectRuleTargets(applied.rule, applied.call).map((target) => ({
        directory: applied.directory,
        target,
      })),
    );
}
