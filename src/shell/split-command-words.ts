import { splitCommandWordTokens } from './split-command-word-tokens.ts';

export function splitCommandWords(text: string): readonly string[] {
  return splitCommandWordTokens(text).map((word) => word.value);
}
