import { readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { defineBench } from '@zgeoff/rig/bench';
import { findSecret } from './find-secret.ts';

const size = 1024 * 1024;

export default defineBench({
  name: 'scan 1MB of source',
  budget: '400ms',
  setup: async () => {
    const corpus = await readCorpus(resolve(import.meta.dirname, '..'));

    return corpus.repeat(Math.ceil(size / corpus.length)).slice(0, size);
  },
  run: (text) => {
    findSecret({ text, path: 'src/example.ts' });
  },
});

async function readCorpus(directory: string): Promise<string> {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });

  const files = entries
    .filter(
      (entry) =>
        entry.isFile() &&
        entry.name.endsWith('.ts') &&
        !entry.name.endsWith('.test.ts') &&
        !entry.name.endsWith('.bench.ts'),
    )
    .map((entry) => join(entry.parentPath, entry.name))
    .toSorted();

  const texts = await Promise.all(files.map((file) => readFile(file, 'utf8')));

  return texts.join('\n');
}
