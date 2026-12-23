import { splitShellTokens } from './split-shell-tokens.ts';

export interface CommandWord {
  readonly value: string;
  readonly raw: string;
}

export function splitCommandWordTokens(text: string): readonly CommandWord[] {
  const words = splitShellTokens(text).tokens.flatMap((token) =>
    token.kind === 'word' ? [{ value: token.value, raw: token.raw }] : [],
  );

  let index = 0;

  while (index < words.length) {
    const word = words[index]?.value ?? '';

    if (/^\w+\+?=/u.test(word) || word === 'sudo' || word === 'command') {
      index += 1;
    } else if (word === 'env') {
      index += 1;

      while (words[index]?.value === '-u' || /^\w+=/u.test(words[index]?.value ?? '')) {
        index += words[index]?.value === '-u' ? 2 : 1;
      }
    } else if (word === 'timeout') {
      index += 2;
    } else {
      break;
    }
  }

  return words.slice(index);
}
