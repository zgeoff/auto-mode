import { expect, test } from 'bun:test';
import { readIgnoredPaths } from './read-ignored-paths.ts';

test('it returns the paths that Git prints as ignored', async () => {
  const ignored = await readIgnoredPaths('/work', ['a', 'b'], {
    env: {},
    signal: AbortSignal.timeout(10_000),
    command: ['/bin/sh', '-c', String.raw`printf "b\0"`, 'git'],
  });

  expect(ignored).toStrictEqual(new Set(['b']));
});

test('it returns an empty set when Git exits 1 for no ignored path', async () => {
  const ignored = await readIgnoredPaths('/work', ['a'], {
    env: {},
    signal: AbortSignal.timeout(10_000),
    command: ['/bin/sh', '-c', 'exit 1', 'git'],
  });

  expect(ignored).toStrictEqual(new Set());
});

test('it returns null when Git fails', async () => {
  const ignored = await readIgnoredPaths('/work', ['a'], {
    env: {},
    signal: AbortSignal.timeout(10_000),
    command: ['/bin/sh', '-c', 'exit 128', 'git'],
  });

  expect(ignored).toBeNull();
});

test('it returns null when the deadline stops Git', async () => {
  const ignored = await readIgnoredPaths('/work', ['a'], {
    env: {},
    signal: AbortSignal.timeout(50),
    command: ['/bin/sh', '-c', 'sleep 5', 'git'],
  });

  expect(ignored).toBeNull();
});
