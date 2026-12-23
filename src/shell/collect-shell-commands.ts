import { collectSeparators } from './collect-separators.ts';
import { resolveShellPath } from './resolve-shell-path.ts';
import { splitCommandWordTokens } from './split-command-word-tokens.ts';
import { splitShellCommand } from './split-shell-command.ts';
import { splitShellTokens } from './split-shell-tokens.ts';

export interface ShellCommand {
  readonly words: readonly string[];
  readonly rawWords: readonly string[];
  readonly directory: string | null;
  readonly writeTargets: readonly string[];
  readonly rawWriteTargets: readonly string[];
}

// Which pipe makes the directory unknown after a `cd`: any in the command, or
// only one in the pipeline that holds the `cd`.
type DirectoryPipe = 'any-pipe' | 'own-pipeline';

export function collectShellCommands(
  command: string,
  cwd: string | null,
  home: string,
  directoryPipe: DirectoryPipe = 'any-pipe',
): ShellCommand[] {
  const separators = collectSeparators(command);
  const hasPipe = separators.some((operators) => operators.includes('|'));
  let directory: string | null = cwd;

  return splitShellCommand(command).segments.map((segment, index) => {
    const tokens = splitCommandWordTokens(segment.text);
    const words = tokens.map((token) => token.value);
    const writes = collectWrites(segment.text);

    const entry = {
      words,
      rawWords: tokens.map((token) => token.raw),
      directory,
      writeTargets: writes.map((write) => write.target),
      rawWriteTargets: writes.map((write) => write.raw),
    };

    // A `cd` inside a pipeline runs in a subshell.
    if (words[0] === 'cd') {
      const isPiped =
        directoryPipe === 'any-pipe'
          ? hasPipe
          : [separators[index], separators[index + 1]].some(
              (operators) => operators?.includes('|') === true,
            );

      directory = isPiped ? null : resolveShellPath(directory, words[1] ?? home, home);
    }

    return entry;
  });
}

// `>&2` and `2>&1` duplicate a descriptor and write no file, and an input
// redirection writes none either.
const WRITE_REDIRECTS: ReadonlySet<string> = new Set(['>', '>>', '>|', '&>', '&>>']);

function collectWrites(text: string): { readonly target: string; readonly raw: string }[] {
  return splitShellTokens(text).tokens.flatMap((token) =>
    token.kind === 'redirect' &&
    token.target !== null &&
    token.target !== '' &&
    WRITE_REDIRECTS.has(token.operator.replace(/^\d+/u, ''))
      ? [
          {
            target: token.target,
            raw: text.slice(token.start + token.operator.length, token.end).trim(),
          },
        ]
      : [],
  );
}
