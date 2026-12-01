import { join } from 'node:path';
import { defineBench } from '@zgeoff/rig/bench';

const scannerPath = join(import.meta.dirname, 'find-secret.ts');

export default defineBench({
  name: 'start bun and load the secret scanner',
  budget: '40ms',
  run: async () => {
    const child = Bun.spawn(
      [process.execPath, '--no-env-file', '-e', `await import(${JSON.stringify(scannerPath)})`],
      { stdout: 'ignore', stderr: 'inherit' },
    );

    const exitCode = await child.exited;

    if (exitCode !== 0) {
      throw new Error(`loading the secret scanner in a fresh bun exited with code ${exitCode}`);
    }
  },
});
