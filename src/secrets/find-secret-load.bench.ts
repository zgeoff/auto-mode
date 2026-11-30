import { join } from 'node:path';
import { defineBench } from '@zgeoff/rig/bench';

const scannerPath = join(import.meta.dirname, 'find-secret.ts');

// A worker starts with an empty module registry, so its import is a cold load. Each worker boots
// in setup and idles, so a run times the import and one message each way, not the boot.
const workerSource = `
self.onmessage = async (event) => {
  await import(event.data);
  self.postMessage('loaded');
};
self.postMessage('ready');
`;

const idleWorkerCount = 40;

interface IdleWorkers {
  readonly workers: Worker[];
  readonly [Symbol.asyncDispose]: () => Promise<void>;
}

export default defineBench({
  name: 'cold load of the secret scanner',
  budget: '40ms',
  setup: async (): Promise<IdleWorkers> => {
    const url = URL.createObjectURL(new Blob([workerSource]));
    const workers = Array.from({ length: idleWorkerCount }, () => new Worker(url));

    await Promise.all(workers.map((worker) => waitForMessage(worker, 'ready')));

    return {
      workers,
      [Symbol.asyncDispose]: () => {
        URL.revokeObjectURL(url);

        for (const worker of workers) {
          worker.terminate();
        }

        return Promise.resolve();
      },
    };
  },
  run: async (idle) => {
    const worker = idle.workers.pop();

    if (worker === undefined) {
      throw new Error(`the cold load bench booted ${idleWorkerCount} workers and ran out of them`);
    }

    const loaded = waitForMessage(worker, 'loaded');

    worker.postMessage(scannerPath, []);

    await loaded;
  },
});

function waitForMessage(worker: Worker, expected: string): Promise<void> {
  return new Promise((resolve, reject) => {
    worker.addEventListener('error', (event) => reject(new Error(event.message)), { once: true });

    worker.addEventListener(
      'message',
      (event) => {
        if (event.data === expected) {
          resolve();
        }
      },
      { once: true },
    );
  });
}
