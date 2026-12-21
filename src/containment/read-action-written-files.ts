import type { KeyOptions } from '../config/types.ts';
import { readWrittenFiles } from '../git/read-written-files.ts';
import type { CheckoutReader } from '../git/types.ts';
import type { ActionRequest } from '../request/types.ts';
import type { WrittenFile } from '../types.ts';
import { collectWriteTargets } from './collect-write-targets.ts';

// The Git status of each file the action writes. When Git cannot be asked at
// all, each file is unknown.
export function readActionWrittenFiles(
  request: ActionRequest,
  options: Readonly<KeyOptions>,
  readCheckout: CheckoutReader,
): Promise<WrittenFile[]> {
  const host = options.runtime.host;

  const targets = collectWriteTargets(
    { tool: request.toolName, cwd: request.cwd, input: request.toolInput },
    host.home,
  );

  return readWrittenFiles(targets, { env: host.env, readCheckout, deadline: options }).catch(() =>
    targets.map((target) => ({ path: target.written, status: 'unknown' })),
  );
}
