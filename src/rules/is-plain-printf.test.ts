import { expect, test } from 'bun:test';
import { isPlainPrintf } from './is-plain-printf.ts';

test.each([
  [['ready']],
  [['%s', 'fern']],
  [['--', '%s', 'fern']],
  [[String.raw`%s\n`, 'fern', 'moss']],
  [[String.raw`%-10s|%5.2s|%b|%q\t100%%\n`, 'a', 'b', 'c', 'd']],
  [[String.raw`\x01\x02\x03`]],
  [[String.raw`it\'s`]],
  [['two\nlines\n']],
  [['%s', '-v']],
  [['====\n']],
])('it takes %j as printing alone', (args) => {
  expect(isPlainPrintf(args)).toBeTrue();
});

test.each([
  ['no format', []],
  ['no format after the options end', ['--']],
  ['an option that sets a variable', ['-v', 'PATH', '%s', './bin']],
  ['the same option with its name joined', ['-vPATH', '%s', './bin']],
  ['a conversion that sets a variable', ['%n', 'PATH']],
  ['the same conversion after text', ['ready%n', 'PATH']],
  ['the same conversion after an escaped percent', ['%%%n', 'PATH']],
  ['the same conversion with a width', ['%5n', 'PATH']],
  ['the same conversion with a length', ['%ln', 'PATH']],
  ['the same conversion after the options end', ['--', '%n', 'PATH']],
  ['a percent written as a hexadecimal escape', [String.raw`\x25n`, 'PATH']],
  ['a percent written as an octal escape', [String.raw`\045n`, 'PATH']],
  ['a percent written as a Unicode escape', [String.raw`\u0025n`, 'PATH']],
  ['a number, which zsh evaluates', ['%d', 'PATH=7']],
  ['a width from an argument, which zsh evaluates', ['%*s', 'PATH=7', 'x']],
  ['a precision from an argument, which zsh evaluates', ['%.*s', 'PATH=7', 'x']],
  ['an argument picked by its position', ['%1$s', 'x']],
  ['a date format', ['%(%F)T', '-1']],
  ['an unfinished conversion', ['100%']],
  ['a format that zsh replaces with the path of a program', ['=tool']],
])('it refuses %s', (_, args) => {
  expect(isPlainPrintf(args)).toBeFalse();
});
