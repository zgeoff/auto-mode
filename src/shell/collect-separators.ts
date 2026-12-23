import { splitShellTokens } from './split-shell-tokens.ts';

// The separators around each segment of a command: the ones before segment n at
// index n, and the ones after the last segment at the end.
export function collectSeparators(command: string): string[][] {
  const separators: string[][] = [[]];
  let isInSegment = false;

  for (const token of splitShellTokens(command).tokens) {
    if (token.kind === 'separator') {
      if (isInSegment) {
        separators.push([]);
      }

      separators.at(-1)?.push(token.operator);
      isInSegment = false;
    } else if (token.kind !== 'comment' && token.kind !== 'heredoc') {
      isInSegment = true;
    }
  }

  return isInSegment ? [...separators, []] : separators;
}
