// The shell expands `*`, `?`, `[` and `{` only outside quotes and escapes.
export function hasUnquotedGlob(raw: string): boolean {
  let quote: 'single' | 'ansi' | 'double' | null = null;

  for (let index = 0; index < raw.length; index += 1) {
    const char = raw.charAt(index);

    if (quote === 'single' || quote === 'ansi') {
      if (char === '\\' && quote === 'ansi') {
        index += 1;
      } else if (char === "'") {
        quote = null;
      }
    } else if (char === '\\') {
      index += 1;
    } else if (char === '"') {
      quote = quote === 'double' ? null : 'double';
    } else if (quote === null && char === "'") {
      quote = 'single';
    } else if (quote === null && char === '$' && raw.charAt(index + 1) === "'") {
      quote = 'ansi';
      index += 1;
    } else if (quote === null && /[*?[{]/u.test(char)) {
      return true;
    }
  }

  return false;
}
