import { isAbsolute, join, normalize } from 'node:path';
import { hasExpansion } from './has-expansion.ts';
import { hasUnquotedGlob } from './has-unquoted-glob.ts';
import { resolveShellPath } from './resolve-shell-path.ts';

const HOME_WORD = /^"?(?:\$HOME|\$\{HOME\})(?:\/[^$`"\\]*)?"?$/u;

// The absolute path a path word names, read with its quotes. A word the shell
// expands into names this cannot know, such as a glob or a variable other than
// HOME, resolves to null, and a quoted `$` or `~` is the literal character.
export function resolveShellWord(
  directory: string | null,
  word: Readonly<{ value: string; raw: string }>,
  home: string,
): string | null {
  const isExpanded = hasExpansion(word.raw, 'any');

  if (hasUnquotedGlob(word.raw) || (isExpanded && !HOME_WORD.test(word.raw))) {
    return null;
  }

  if (isExpanded || word.raw.startsWith('~') || !/^[~$]|[$`]/u.test(word.value)) {
    return resolveShellPath(directory, word.value, home);
  }

  if (word.value === '' || (directory === null && !isAbsolute(word.value))) {
    return null;
  }

  const absolute = isAbsolute(word.value) ? word.value : join(directory ?? '', word.value);

  return normalize(absolute).replace(/(?<=.)\/$/u, '');
}
