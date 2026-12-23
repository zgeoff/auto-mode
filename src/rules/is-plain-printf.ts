// A format of text, plain escapes and the conversions that print an argument as
// text. `%n` sets a variable, and zsh evaluates the argument of `%d` or `*` as
// arithmetic, which can set one or run a command. zsh may read `\x25` as `%`.
const TEXT_FORMAT =
  /^(?:[^%\\]|%%|%-?\d*(?:\.\d+)?[bqs]|\\(?:[abfnrtv\\"']|x(?!25)[\da-f]{2}))*$/iu;

// Whether printf only prints. An option such as `-v` sets a variable.
export function isPlainPrintf(args: readonly string[]): boolean {
  const [first, second] = args;
  const format = first === '--' ? second : first;

  return (
    format !== undefined && (first === '--' || !format.startsWith('-')) && TEXT_FORMAT.test(format)
  );
}
