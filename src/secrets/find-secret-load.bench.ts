import { resolve } from 'node:path';
import { defineBench } from '@zgeoff/rig/bench';

const scannerPath = resolve(import.meta.dirname, 'find-secret.ts');

export default defineBench({
  name: 'cold load of the secret scanner',
  budget: '40ms',
  run: async () => {
    const child = Bun.spawn(
      [process.execPath, '--no-env-file', '-e', `await import(${JSON.stringify(scannerPath)})`],
      { stdout: 'ignore', stderr: 'inherit' },
    );

    const exitCode = await child.exited;

    if (exitCode !== 0) {
      throw new Error(`the cold load of the secret scanner exited with ${exitCode}`);
    }
  },
});
