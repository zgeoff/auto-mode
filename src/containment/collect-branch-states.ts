import type { ShellCommand } from '../shell/collect-shell-commands.ts';
import { isUnresolvedWord } from '../shell/is-unresolved-word.ts';
import { splitGitCommand } from '../shell/split-git-command.ts';
import type { CreatedBranch } from './types.ts';

// What the segments before one did to the branches of the working directory.
export interface BranchState {
  readonly created: readonly CreatedBranch[];

  // The created branch that is certainly checked out in the working directory
  // when this segment runs.
  readonly current: string | null;

  // Whether one of those segments may have checked out another branch.
  readonly isSwitched: boolean;
}

export function collectBranchStates(
  command: string,
  entries: readonly ShellCommand[],
  separators: readonly (readonly string[])[],
  cwd: string,
): BranchState[] {
  let state: BranchState = { created: [], current: null, isSwitched: false };
  let isSkippable = false;

  // Either can move a command to another repository without changing directory.
  const isRedirected = /\bGIT_DIR=|--git-dir\b/u.test(command);

  // Two moves to folders that the text doesn't settle can end in different ones.
  const moves = command.match(/(?<![\w-])(?:cd|pushd|popd|-C)(?=\s)/gu) ?? [];

  return entries.map((entry, index) => {
    const before = separators[index] ?? [];
    const isPiped = before.includes('|') || separators[index + 1]?.includes('|') === true;

    // A segment after `||` may not run, and nor may what `&&` ties to it.
    if (before.includes('||')) {
      isSkippable = true;
    } else if (!before.includes('&&') && !before.includes('|')) {
      isSkippable = false;
    }

    // After anything but `&&` or a pipe, the segment that created the branch may
    // have failed and left another one checked out.
    if (!before.includes('&&') && !before.includes('|')) {
      state = { ...state, current: null };
    }

    const found = state;
    const made = isPiped || isSkippable || isRedirected ? null : findCreatedBranch(entry);
    const branch = made?.directory === null && moves.length > 1 ? null : made;

    state = {
      ...state,
      created: [
        ...state.created.filter((known) => !isTakenOver(known.name, entry.words)),
        ...(branch === null ? [] : [branch]),
      ],
    };

    if (canSwitchBranch(entry.words)) {
      state = {
        ...state,
        current: branch?.directory === cwd ? branch.name : null,
        isSwitched: true,
      };
    }

    return found;
  });
}

const CREATE_OPTIONS: Readonly<Record<string, readonly string[]>> = {
  checkout: ['-b'],
  switch: ['-c', '--create'],
};

// `-B` and `-C` can take over a branch that exists, so they create nothing here.
function findCreatedBranch(entry: Readonly<ShellCommand>): CreatedBranch | null {
  const [name, ...args] = entry.words;

  if (name !== 'git') {
    return null;
  }

  const git = splitGitCommand(args, entry.directory, '');
  const [subcommand = '', ...rest] = git.args;

  if (subcommand === 'branch') {
    return rest.some((word) => word.startsWith('-'))
      ? null
      : buildCreatedBranch(rest[0], git.directory);
  }

  const option = rest.findIndex((word) => CREATE_OPTIONS[subcommand]?.includes(word) === true);

  return option === -1 ? null : buildCreatedBranch(rest[option + 1], git.directory);
}

function buildCreatedBranch(
  name: string | undefined,
  directory: string | null,
): CreatedBranch | null {
  return name === undefined || isUnresolvedWord(name) ? null : { name, directory };
}

// These forms reset a branch that exists, so the name may be another person's.
function isTakenOver(branch: string, words: readonly string[]): boolean {
  return (
    words.includes(branch) &&
    words.some((word) => /^(?:-B|-C|-f|-M|--force|--force-create)$/u.test(word)) &&
    words.some((word) => /^(?:checkout|switch|branch)$/u.test(word))
  );
}

const BRANCH_CHANGERS: ReadonlySet<string> = new Set([
  'bisect',
  'checkout',
  'rebase',
  'switch',
  'symbolic-ref',
]);

function canSwitchBranch(words: readonly string[]): boolean {
  const [name, ...args] = words;

  if (name !== 'git') {
    return /\b(?:git|gh|wt)\b.*\b(?:checkout|switch|rebase|symbolic-ref)\b/su.test(words.join(' '));
  }

  const [subcommand, ...rest] = splitGitCommand(args, null, '').args;

  // A `--` with nothing after it names no file, so Git still switches.
  if (subcommand === 'checkout' && rest.slice(0, -1).includes('--')) {
    return false;
  }

  return (
    BRANCH_CHANGERS.has(subcommand ?? '') ||
    (subcommand === 'branch' && rest.some((word) => /^(?:-m|-M|--move)$/u.test(word))) ||
    (subcommand === 'stash' && rest[0] === 'branch')
  );
}
