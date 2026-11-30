import { join } from 'node:path';
import { defineBench } from '@zgeoff/rig/bench';

const scannerPath = join(import.meta.dirname, 'find-secret.ts');

// A worker starts with an empty module registry, so its import is a cold load. Each worker boots
// in setup and waits on a shared flag, so a run times the import, and the start and finish signals
// cross shared memory, not a message exchange.
const workerSource = `
self.onmessage = async (event) => {
  const flags = new Int32Array(event.data.flags);

  self.postMessage('ready');
  await Atomics.waitAsync(flags, 0, 0).value;
  await import(event.data.scannerPath);
  Atomics.store(flags, 1, 1);
  Atomics.notify(flags, 1);
};
`;

const idleWorkerCount = 40;

interface IdleWorker {
  readonly worker: Worker;
  readonly flags: Int32Array<SharedArrayBuffer>;
}

interface IdleWorkers {
  readonly idle: IdleWorker[];
  readonly [Symbol.asyncDispose]: () => Promise<void>;
}

export default defineBench({
  name: 'cold load of the secret scanner',
  budget: '40ms',
  setup: async (): Promise<IdleWorkers> => {
    const url = URL.createObjectURL(new Blob([workerSource]));

    const idle = Array.from({ length: idleWorkerCount }, () => {
      const flags = new Int32Array(new SharedArrayBuffer(2 * Int32Array.BYTES_PER_ELEMENT));

      return { worker: new Worker(url), flags };
    });

    await Promise.all(
      idle.map(async (entry) => {
        const ready = waitForReady(entry.worker);

        entry.worker.postMessage({ flags: entry.flags.buffer, scannerPath }, []);

        await ready;
      }),
    );

    return {
      idle,
      [Symbol.asyncDispose]: () => {
        URL.revokeObjectURL(url);

        for (const entry of idle) {
          entry.worker.terminate();
        }

        return Promise.resolve();
      },
    };
  },
  run: async (context) => {
    const next = context.idle.pop();

    if (next === undefined) {
      throw new Error(`the cold load bench booted ${idleWorkerCount} workers and ran out of them`);
    }

    Atomics.store(next.flags, 0, 1);
    Atomics.notify(next.flags, 0);

    await Atomics.waitAsync(next.flags, 1, 0).value;
  },
});

function waitForReady(worker: Worker): Promise<void> {
  return new Promise((resolve, reject) => {
    worker.addEventListener('error', (event) => reject(new Error(event.message)), { once: true });

    worker.addEventListener(
      'message',
      (event) => {
        if (event.data === 'ready') {
          resolve();
        }
      },
      { once: true },
    );
  });
}
