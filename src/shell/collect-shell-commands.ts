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

export function collectShellCommands(
  command: string,
  cwd: string | null,
  home: string,
): ShellCommand[] {
  const hasPipe = splitShellTokens(command).tokens.some(
    (token) => token.kind === 'separator' && token.operator === '|',
  );

  let directory: string | null = cwd;

  return splitShellCommand(command).segments.map((segment) => {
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
      directory = hasPipe ? null : resolveShellPath(directory, words[1] ?? home, home);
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
