import { hasOption } from './has-option.ts';
import type { ProgramEntry, WriteRule } from './program-table.ts';
import { splitAtSeparator, splitProgramCall } from './split-program-call.ts';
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

  const transfers =
    separator === undefined ? [] : splitAtSeparator(program.entry, program.words, separator);

  if (transfers.length > 1) {
    return transfers.flatMap((words) => collectAppliedRules({ ...program, words }, start));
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

function isRuleApplied(
  rule: Readonly<WriteRule>,
  call: Readonly<ProgramCall>,
  words: readonly string[],
): boolean {
  const optionValue = rule.optionValue;

  return (
    (rule.flags === undefined || hasOption(call, rule.flags)) &&
    (!hasOption(call, rule.readFlags ?? []) || hasOption(call, rule.unlessFlags ?? [])) &&
    call.operands.length >= (rule.minOperands ?? 0) &&
    !isReadRun(rule, words) &&
    !isReadScript(rule, call) &&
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

function isReadRun(rule: Readonly<WriteRule>, words: readonly string[]): boolean {
  const runs = rule.readRuns;

  return (
    runs !== undefined &&
    !words.some((word) => runs.unlessWords.test(word)) &&
    words.every(
      (word, index) => !runs.options.includes(word) || runs.programs.has(words[index + 1] ?? ''),
    )
  );
}

function isReadScript(rule: Readonly<WriteRule>, call: Readonly<ProgramCall>): boolean {
  const [first = '', second = ''] = call.operands;
  const script = first === 'run' ? second : first;

  return rule.readScripts?.test(script) === true;
}
