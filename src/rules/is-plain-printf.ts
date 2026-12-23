// A format of text, plain escapes and the conversions that print an argument as
// text. `%n` sets a variable, and zsh evaluates the argument of `%d` or `*` as
// arithmetic, which can set one or run a command. zsh may read `\x25` as `%`.
const TEXT_FORMAT =
  /^(?:[^%\\]|%%|%-?\d*(?:\.\d+)?[bqs]|\\(?:[abfnrtv\\"']|x(?!25)[\da-f]{2}))*$/iu;

// zsh replaces an unquoted `=tool` with that program's path, whose text could
// hold a conversion.
const PROGRAM_PATH = /^=[^=\s]/u;

// Whether printf only prints. An option such as `-v` sets a variable.
export function isPlainPrintf(args: readonly string[]): boolean {
  const [first, second] = args;
  const format = first === '--' ? second : first;

  return (
    format !== undefined &&
    (first === '--' || !format.startsWith('-')) &&
    !PROGRAM_PATH.test(format) &&
    TEXT_FORMAT.test(format)
  );
}
