import { hasOption } from './has-option.ts';
import type { ProgramEntry, WriteRule } from './program-table.ts';
import { splitProgramCall } from './split-program-call.ts';
import type { ProgramCall } from './types.ts';

export interface AppliedRule {
  readonly rule: WriteRule;
  readonly call: ProgramCall;
  readonly command: readonly string[];
  readonly directory: string | null;
}

export interface AppliedProgram {
  readonly entry: Readonly<ProgramEntry>;
  readonly command: readonly string[];
  readonly words: readonly string[];
}

// The rules of a program's table entry that apply to one call, each with the
// call split by the entry that holds the rule.
export function collectAppliedRules(
  program: Readonly<AppliedProgram>,
  start: Readonly<{ directory: string | null; home: string; call: readonly string[] }>,
): AppliedRule[] {
  const separator = program.entry.separator;

  if (separator !== undefined && program.words.includes(separator)) {
    return splitAtSeparator(program.words, separator).flatMap((words) =>
      collectAppliedRules({ ...program, words }, start),
    );
  }

  const call = splitProgramCall(program.entry, program.words, start.directory, start.home);
  const directory = call.directory;

  if (call.subcommand !== null) {
    return collectAppliedRules(
      {
        entry: call.subcommand.entry,
        command: [...program.command, call.subcommand.name],
        words: call.subcommand.words,
      },
      { ...start, directory },
    );
  }

  return (program.entry.writes ?? [])
    .filter((rule) => isRuleApplied(rule, call, start.call))
    .map((rule) => ({ rule, call, command: program.command, directory }));
}

function splitAtSeparator(words: readonly string[], separator: string): string[][] {
  const groups: string[][] = [[]];

  for (const word of words) {
    if (word === separator) {
      groups.push([]);
    } else {
      groups.at(-1)?.push(word);
    }
  }

  return groups;
}

function isRuleApplied(
  rule: Readonly<WriteRule>,
  call: Readonly<ProgramCall>,
  words: readonly string[],
): boolean {
  const optionValue = rule.optionValue;

  return (
    (rule.flags === undefined || hasOption(call, rule.flags)) &&
    !hasOption(call, rule.readFlags ?? []) &&
    (rule.words ?? []).every((pattern) => words.some((word) => pattern.test(word))) &&
    (optionValue === undefined ||
      call.options.some(
        (option) =>
          optionValue.options.includes(option.name) &&
          option.value !== undefined &&
          optionValue.value.test(option.value),
      ))
  );
}
