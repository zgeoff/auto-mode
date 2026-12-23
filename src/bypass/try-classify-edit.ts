import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import type { HostEnvironment } from '../config/types.ts';
import { readCheckout } from '../git/read-checkout.ts';
import type { CheckoutReader } from '../git/types.ts';
import type { ActionRequest } from '../request/types.ts';
import type { OwnedScope } from '../scope/types.ts';
import type { EditClassification } from './classify-edit.ts';
import { findEditFields } from './find-edit-fields.ts';
import { readProtectedPaths } from './read-protected-paths.ts';
import type { PolicyPaths } from './read-protected-paths.ts';
import { resolveEditTarget } from './resolve-edit-target.ts';

export interface EditFileReader {
  readonly resolveEditTarget: (path: string) => Promise<string | null>;
  readonly readCheckout: CheckoutReader;
  readonly readFile: (path: string) => Promise<string>;
}

const DISK_EDIT_FILE_READER: EditFileReader = {
  resolveEditTarget,
  readCheckout,
  readFile: (path) => readFile(path, 'utf8'),
};

// With these set, git reads another checkout than the one a path sits in, so
// no target's checkout can be known.
const GIT_OVERRIDES = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_COMMON_DIR'];

interface EditClassifyOptions {
  readonly host: Readonly<HostEnvironment>;
  readonly config: Readonly<PolicyPaths>;
  readonly reader?: Readonly<Partial<EditFileReader>> | undefined;
}

export async function tryClassifyEdit(
  request: Readonly<ActionRequest>,
  scope: Readonly<OwnedScope>,
  options: Readonly<EditClassifyOptions>,
): Promise<EditClassification | null> {
  const host = options.host;
  const files = { ...DISK_EDIT_FILE_READER, ...options.reader };
  const fields = findEditFields(request.toolName);
  const path = fields === null ? undefined : request.toolInput[fields.path];

  if (typeof path !== 'string' || path === '') {
    return null;
  }

  try {
    const requested = resolve(request.cwd, path);

    const [target, worktrees] = await Promise.all([
      files.resolveEditTarget(requested),
      Promise.all(scope.worktrees.map((worktree) => files.resolveEditTarget(worktree))),
    ]);

    if (target === null || GIT_OVERRIDES.some((name) => host.env[name] !== undefined)) {
      return null;
    }

    const [checkout, current] = await Promise.all([
      files.readCheckout(dirname(target), host.env),
      request.toolName === 'Edit' ? files.readFile(target).catch(() => null) : null,
    ]);

    const protectedPaths = await readProtectedPaths(checkout, host, options.config);

    if (protectedPaths === null) {
      return { kind: 'jev', reason: 'the hooks of the checkout cannot be told' };
    }

    // The rule set and its regex engine add about 10 ms to a CLI start, so
    // only an edit that reaches this point loads them.
    const bypass = await import('./classify-edit.ts');

    return bypass.classifyEdit(
      {
        toolName: request.toolName,
        toolInput: request.toolInput,
        requested,
        target,
        checkout: checkout?.worktree ?? null,
        current,
      },
      {
        worktrees: worktrees.filter((worktree) => worktree !== null),
        protectedPaths,
      },
    );
  } catch {
    return null;
  }
}
