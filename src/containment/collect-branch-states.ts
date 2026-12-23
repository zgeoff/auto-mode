import type { ShellCommand } from '../shell/collect-shell-commands.ts';
import { isUnresolvedWord } from '../shell/is-unresolved-word.ts';
import { splitGitCommand } from '../shell/split-git-command.ts';

// What the segments before one did to the branches of the working directory.
export interface BranchState {
  // The branches those segments create, in any directory.
  readonly created: readonly string[];

  // The created branch that is certainly checked out in the working directory
  // when this segment runs.
  readonly current: string | null;

  // Whether one of those segments may have checked out another branch.
  readonly isSwitched: boolean;
}

export function collectBranchStates(
  entries: readonly ShellCommand[],
  separators: readonly (readonly string[])[],
  cwd: string,
): BranchState[] {
  let state: BranchState = { created: [], current: null, isSwitched: false };
  let isSkippable = false;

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

    if (canSwitchBranch(entry.words)) {
      const branch = isPiped || isSkippable ? null : findCreatedBranch(entry);

      state = {
        created: branch === null ? state.created : [...state.created, branch.name],
        current: branch?.directory === cwd ? branch.name : null,
        isSwitched: true,
      };
    }

    return found;
  });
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
    return /\b(?:checkout|switch|rebase|symbolic-ref)\b/u.test(words.join(' '));
  }

  const [subcommand, ...rest] = splitGitCommand(args, null, '').args;

  if (subcommand === 'checkout' && rest.includes('--')) {
    return false;
  }

  return (
    BRANCH_CHANGERS.has(subcommand ?? '') ||
    (subcommand === 'branch' && rest.some((word) => /^(?:-m|-M|--move)$/u.test(word))) ||
    (subcommand === 'stash' && rest[0] === 'branch')
  );
}

interface CreatedBranch {
  readonly name: string;
  readonly directory: string | null;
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
  const option = rest.findIndex((word) => CREATE_OPTIONS[subcommand]?.includes(word) === true);
  const created = option === -1 ? undefined : rest[option + 1];

  return created === undefined || isUnresolvedWord(created)
    ? null
    : { name: created, directory: git.directory };
}
