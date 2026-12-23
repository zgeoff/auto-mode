import { resolveShellPath } from '../shell/resolve-shell-path.ts';
import { findProgramEntry } from './find-program-entry.ts';
import type { OptionPattern, ProgramEntry } from './program-table.ts';
import type { CallOption, ProgramCall } from './types.ts';

export function splitProgramCall(
  entry: Readonly<ProgramEntry>,
  words: readonly string[],
  start: string | null,
  home: string,
): ProgramCall {
  const options: CallOption[] = [];
  const operands: string[] = [];
  const directoryOptions = entry.directoryOptions ?? [];
  let directory = start;
  let isOptionsEnd = false;

  for (let index = 0; index < words.length; index += 1) {
    const word = words[index] ?? '';

    if (isOptionsEnd || !word.startsWith('-') || word === '-') {
      const canBeSubcommand =
        operands.length === 0 && !(isOptionsEnd && entry.separatorEndsSubcommands === true);

      const subcommand = canBeSubcommand ? findSubcommand(entry, word) : undefined;

      if (subcommand !== undefined) {
        return {
          options,
          operands,
          directory,
          subcommand: { name: word, entry: subcommand, words: words.slice(index + 1) },
        };
      }

      operands.push(word);

      isOptionsEnd ||= entry.optionsEndAtOperand === true;
    } else if (word === '--') {
      isOptionsEnd = true;
    } else {
      const split = splitOption(
        [...directoryOptions, ...(entry.valueOptions ?? [])],
        word,
        words[index + 1],
      );

      for (const option of split.options) {
        if (directoryOptions.includes(option.name)) {
          // A directory option such as `git -C` moves the directory the program
          // runs in, so every later relative path resolves against it.
          directory = resolveShellPath(directory, option.value ?? '', home);
        }
      }

      for (const option of split.options) {
        const negation = entry.negations?.[option.name];

        if (negation === undefined) {
          options.push(option);
        } else {
          undoOptions(options, negation);
        }
      }

      index += split.isValueNext ? 1 : 0;
    }
  }

  return { options, operands, directory, subcommand: null };
}

export function splitAtSeparator(
  entry: Readonly<ProgramEntry>,
  words: readonly string[],
  separator: string,
): string[][] {
  const groups: string[][] = [[]];
  const valueOptions = [...(entry.directoryOptions ?? []), ...(entry.valueOptions ?? [])];

  for (let index = 0; index < words.length; index += 1) {
    const word = words[index] ?? '';
    const next = words[index + 1];

    if (word === separator) {
      groups.push([]);
    } else if (
      word.startsWith('-') &&
      word !== '-' &&
      word !== '--' &&
      next !== undefined &&
      splitOption(valueOptions, word, next).isValueNext
    ) {
      groups.at(-1)?.push(word, next);
      index += 1;
    } else {
      groups.at(-1)?.push(word);
    }
  }

  return groups;
}

function findSubcommand(entry: Readonly<ProgramEntry>, word: string): ProgramEntry | undefined {
  const other = entry.otherSubcommand;

  return (
    findProgramEntry(entry.subcommands, word) ??
    (other !== undefined && (other.pattern?.test(word) ?? true) ? other.entry : undefined)
  );
}

function splitOption(
  valueOptions: readonly OptionPattern[],
  word: string,
  next: string | undefined,
): { readonly options: readonly CallOption[]; readonly isValueNext: boolean } {
  for (const pattern of valueOptions) {
    if (typeof pattern !== 'string') {
      if (pattern.test(word)) {
        return { options: [{ name: word, value: next }], isValueNext: true };
      }
    } else if (word === pattern) {
      return { options: [{ name: pattern, value: next }], isValueNext: true };
    } else if (
      pattern.startsWith('--') ? word.startsWith(`${pattern}=`) : word.startsWith(pattern)
    ) {
      const value = word.slice(pattern.length).replace(/^=/u, '');

      return { options: [{ name: pattern, value }], isValueNext: false };
    }
  }

  return splitOptionCluster(valueOptions, word, next);
}

// A short cluster such as `-Dc` sets each flag before its first value option,
// which takes the rest of the cluster, or the next word when nothing follows.
function splitOptionCluster(
  valueOptions: readonly OptionPattern[],
  word: string,
  next: string | undefined,
): { readonly options: readonly CallOption[]; readonly isValueNext: boolean } {
  const letters = /^-[^-]./u.test(word) ? (word.slice(1).match(/./gu) ?? []) : [];
  const at = letters.findIndex((letter) => valueOptions.includes(`-${letter}`));

  if (at === -1) {
    return { options: [{ name: word, value: undefined }], isValueNext: false };
  }

  const attached = word.slice(at + 2);
  const flags = letters.slice(0, at).map((letter) => ({ name: `-${letter}`, value: undefined }));

  return {
    options: [
      ...flags,
      { name: `-${letters[at] ?? ''}`, value: attached === '' ? next : attached },
    ],
    isValueNext: attached === '',
  };
}

function undoOptions(
  options: CallOption[],
  negation: Readonly<{ long: string; short: string }>,
): void {
  const kept = options.flatMap((option) => {
    if (option.name === negation.long) {
      return [];
    }

    if (!/^-[^-]/u.test(option.name) || option.value !== undefined) {
      return [option];
    }

    const name = option.name.replaceAll(negation.short, '');

    return name === '-' ? [] : [{ ...option, name }];
  });

  options.splice(0, options.length, ...kept);
}
