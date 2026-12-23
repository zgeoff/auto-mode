import { expect, test } from 'claude-code/testing';
import { parseNotice } from './parse-notice.ts';

test('it reads a notice of a mistyped heading', () => {
  expect(
    parseNotice(
      '{"notice":"mistyped-rules-heading","path":"/policy/my 👩‍💻 rules.md","line":4,"headings":["## HARD BLOCK rules","## SOFT BLOCK rules"]}',
    ),
  ).toStrictEqual({
    notice: 'mistyped-rules-heading',
    path: '/policy/my 👩‍💻 rules.md',
    line: 4,
    headings: ['## HARD BLOCK rules', '## SOFT BLOCK rules'],
  });
});

test('it reads no notice from empty output', () => {
  expect(parseNotice('')).toBeNull();
});

test('it reads no notice from output that is not JSON', () => {
  expect(parseNotice('not-json synthetic-private-fragment')).toBeNull();
});

test('it reads no notice from a JSON null', () => {
  expect(parseNotice('null')).toBeNull();
});

test('it reads no notice from an array', () => {
  expect(parseNotice('[]')).toBeNull();
});

test('it reads no notice from a verdict', () => {
  expect(parseNotice('{"decision":"allow"}')).toBeNull();
});

test('it reads no notice from another kind of notice', () => {
  expect(
    parseNotice('{"notice":"other","path":"/r.md","line":4,"headings":["## HARD BLOCK rules"]}'),
  ).toBeNull();
});

test('it reads no notice from a notice with an unknown field', () => {
  expect(
    parseNotice(
      '{"notice":"mistyped-rules-heading","path":"/r.md","line":4,"headings":["## HARD BLOCK rules"],"text":"synthetic-private-fragment"}',
    ),
  ).toBeNull();
});

test('it reads no notice from a notice whose heading is not one of the three', () => {
  expect(
    parseNotice(
      '{"notice":"mistyped-rules-heading","path":"/r.md","line":4,"headings":["## Made up"]}',
    ),
  ).toBeNull();
});

test('it reads no notice from a notice without a right heading', () => {
  expect(
    parseNotice('{"notice":"mistyped-rules-heading","path":"/r.md","line":4,"headings":[]}'),
  ).toBeNull();
});

test('it reads no notice from a notice with a line below 1', () => {
  expect(
    parseNotice(
      '{"notice":"mistyped-rules-heading","path":"/r.md","line":0,"headings":["## HARD BLOCK rules"]}',
    ),
  ).toBeNull();
});

test('it reads no notice from a notice whose line is text', () => {
  expect(
    parseNotice(
      '{"notice":"mistyped-rules-heading","path":"/r.md","line":"4","headings":["## HARD BLOCK rules"]}',
    ),
  ).toBeNull();
});

test('it reads no notice from a notice with an empty path', () => {
  expect(
    parseNotice(
      '{"notice":"mistyped-rules-heading","path":"","line":4,"headings":["## HARD BLOCK rules"]}',
    ),
  ).toBeNull();
});

test('it reads no notice from a notice whose path holds a line break', () => {
  expect(
    parseNotice(
      String.raw`{"notice":"mistyped-rules-heading","path":"/r\n.md","line":4,"headings":["## HARD BLOCK rules"]}`,
    ),
  ).toBeNull();
});
