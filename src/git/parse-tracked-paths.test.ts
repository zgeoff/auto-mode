import { expect, test } from 'bun:test';
import { parseTrackedPaths } from './parse-tracked-paths.ts';

function setupTest() {
  const fixedBytes = 62;
  const alignment = 8;

  const buildIndex = (version: number, entries: readonly string[], extension = ''): Buffer => {
    const header = Buffer.alloc(12);

    header.write('DIRC', 0, 'latin1');
    header.writeUInt32BE(version, 4);
    header.writeUInt32BE(entries.length, 8);

    const rows = entries.map((path) => {
      const name = Buffer.from(path);

      return Buffer.concat([
        Buffer.alloc(fixedBytes),
        name,
        Buffer.alloc(alignment - ((fixedBytes + name.length) % alignment)),
      ]);
    });

    return Buffer.concat([header, ...rows, Buffer.from(extension, 'latin1'), Buffer.alloc(20)]);
  };

  return { buildIndex };
}

test('it lists the wanted paths that a version 2 index holds', () => {
  const ctx = setupTest();
  const index = ctx.buildIndex(2, ['a.txt', 'src/b.ts']);

  expect(parseTrackedPaths(index, ['src/b.ts', 'c.txt'])).toStrictEqual({
    tracked: new Set(['src/b.ts']),
    uncertain: new Set(),
  });
});

test('it holds a path under a directory that a sparse index holds as one entry uncertain', () => {
  const ctx = setupTest();
  const index = ctx.buildIndex(2, ['docs/']);

  expect(parseTrackedPaths(index, ['docs/a.md', 'other/a.md'])).toStrictEqual({
    tracked: new Set(),
    uncertain: new Set(['docs/a.md']),
  });
});

test('it returns null for bytes that are too short', () => {
  expect(parseTrackedPaths(Buffer.from('DIRC'), ['a.txt'])).toBeNull();
});

test('it returns null for a wrong signature', () => {
  const bytes = Buffer.concat([Buffer.from('XXXX'), Buffer.alloc(40)]);

  expect(parseTrackedPaths(bytes, ['a.txt'])).toBeNull();
});

test('it returns null for an unknown version', () => {
  const ctx = setupTest();

  expect(parseTrackedPaths(ctx.buildIndex(5, ['a.txt']), ['a.txt'])).toBeNull();
});

test('it returns null for a split index', () => {
  const ctx = setupTest();
  const index = ctx.buildIndex(2, ['a.txt'], 'link\0\0\0\0');

  expect(parseTrackedPaths(index, ['a.txt'])).toBeNull();
});

test('it returns null for an entry count that outruns the bytes', () => {
  const ctx = setupTest();
  const index = Buffer.concat([ctx.buildIndex(2, ['a.txt']).subarray(0, 12), Buffer.alloc(30)]);

  expect(parseTrackedPaths(index, ['a.txt'])).toBeNull();
});
