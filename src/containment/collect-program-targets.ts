import { basename } from 'node:path';
import { collectAppliedRules } from './collect-applied-rules.ts';
import type { AppliedRule } from './collect-applied-rules.ts';
import { collectRuleTargets } from './collect-rule-targets.ts';
import { findProgramEntry } from './find-program-entry.ts';
import { hasOption } from './has-option.ts';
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
      collectFileTargets(applied).map((target) => ({ directory: applied.directory, target })),
    );
}

// A copy or move into a directory writes a file named for each source inside
// it, so the directory alone names no file.
function collectFileTargets(applied: Readonly<AppliedRule>): string[] {
  const targets = collectRuleTargets(applied.rule, applied.call);

  if (applied.rule.intoDirectory !== true) {
    return targets;
  }

  const options = applied.rule.options ?? [];
  const operands = applied.call.operands;
  const isNamed = hasOption(applied.call, options);

  const directories = isNamed
    ? applied.call.options.flatMap((option) =>
        options.includes(option.name) && option.value !== undefined ? [option.value] : [],
      )
    : operands.slice(-1).filter((operand) => operands.length > 1 && operand.endsWith('/'));

  const sources = isNamed ? operands : operands.slice(0, -1);

  return targets.flatMap((target) =>
    directories.includes(target) && sources.length > 0
      ? sources.map((source) => `${target.replace(/\/+$/u, '')}/${basename(source)}`)
      : [target],
  );
}
