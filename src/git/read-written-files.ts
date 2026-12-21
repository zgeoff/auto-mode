import { Stats } from 'node:fs';
import { lstat, readFile, realpath, stat } from 'node:fs/promises';
import { basename, dirname, join, relative, sep } from 'node:path';
import { createDeadlineSignal } from '../config/create-deadline-signal.ts';
import type { HostEnvironment, KeyOptions } from '../config/types.ts';
import type { WriteTarget, WrittenFile, WrittenFileStatus } from '../types.ts';
import { hasGitOverrides } from './has-git-overrides.ts';
import { parseTrackedPaths } from './parse-tracked-paths.ts';
import type { TrackedPaths } from './parse-tracked-paths.ts';
import { readGitEntry } from './read-git-entry.ts';
import { readIgnoredPaths } from './read-ignored-paths.ts';
import type { Checkout, CheckoutReader } from './types.ts';

export interface WrittenFilesOptions {
  readonly env: HostEnvironment['env'];
  readonly readCheckout: CheckoutReader;
  readonly deadline: Readonly<KeyOptions>;
  readonly gitCommand?: readonly [string, ...string[]];
}

export const MAX_CHECKED_TARGETS = 8;

type Verdict = WrittenFileStatus | { readonly checkout: Checkout; readonly relativePath: string };

// The Git status of each file the action writes, in the order the action
// names them. A file that Git cannot answer for is unknown.
export async function readWrittenFiles(
  targets: readonly WriteTarget[],
  options: Readonly<WrittenFilesOptions>,
): Promise<WrittenFile[]> {
  const listed = targets.filter(
    (target, index) =>
      targets.findIndex(
        (other) => other.written === target.written && other.path === target.path,
      ) === index,
  );

  const checked = listed.slice(0, MAX_CHECKED_TARGETS);

  const found = hasGitOverrides(options.env)
    ? checked.map((): Verdict => 'unknown')
    : await Promise.all(checked.map((target) => readTargetCheckout(target, options)));

  const placed = found.flatMap((entry) => (typeof entry === 'string' ? [] : [entry]));
  const worktrees = [...new Set(placed.map((entry) => entry.checkout.worktree))];

  const read = await Promise.all(
    worktrees.map((worktree) => {
      const inWorktree = placed.filter((entry) => entry.checkout.worktree === worktree);
      const [first] = inWorktree;

      return first === undefined
        ? Promise.resolve(new Map<string, WrittenFileStatus>())
        : readCheckoutStatuses(
            first.checkout,
            inWorktree.map((entry) => entry.relativePath),
            options,
          );
    }),
  );

  const statuses = new Map(worktrees.map((worktree, index) => [worktree, read[index]]));

  return listed.map((target, index) => {
    const verdict = found[index];

    if (verdict === undefined) {
      return { path: target.written, status: 'unknown' };
    }

    if (typeof verdict === 'string') {
      return { path: target.written, status: verdict };
    }

    const status = statuses.get(verdict.checkout.worktree)?.get(verdict.relativePath);

    return { path: target.written, status: status ?? 'unknown' };
  });
}

async function readTargetCheckout(
  target: Readonly<WriteTarget>,
  options: Readonly<WrittenFilesOptions>,
): Promise<Verdict> {
  if (target.path === null) {
    return 'unknown';
  }

  try {
    const path = await readRealPath(target.path);

    const directory = dirname(path);

    const checkout = await options.readCheckout(directory, options.env);

    if (checkout === null) {
      // A Git entry that readCheckout cannot read is a checkout all the same.
      const entry = await readGitEntry(directory);

      return entry === null ? 'no-repository' : 'unknown';
    }

    const relativePath = relative(checkout.worktree, path);

    return relativePath === '' ||
      relativePath === '.git' ||
      relativePath.startsWith(`.git${sep}`) ||
      relativePath.startsWith('..')
      ? 'unknown'
      : { checkout, relativePath: relativePath.split(sep).join('/') };
  } catch {
    return 'unknown';
  }
}

const ABSENT_CODES = new Set(['ENOENT', 'ENOTDIR']);

// The path the write lands on: links in the path and in its deepest existing
// ancestor are followed, and a link that leads nowhere has no answer.
async function readRealPath(path: string): Promise<string> {
  try {
    return await realpath(path);
  } catch (error) {
    const isAbsent =
      error instanceof Error && 'code' in error && ABSENT_CODES.has(String(error.code));

    const link = isAbsent ? await lstat(path).catch(() => null) : null;
    const parent = dirname(path);

    if (!isAbsent || link !== null || parent === path) {
      throw error;
    }

    const real = await readRealPath(parent);

    return join(real, basename(path));
  }
}

async function readCheckoutStatuses(
  checkout: Checkout,
  paths: readonly string[],
  options: Readonly<WrittenFilesOptions>,
): Promise<Map<string, WrittenFileStatus>> {
  const found = await readTrackedPaths(checkout, paths);

  if (found === null) {
    return new Map(paths.map((path) => [path, 'unknown']));
  }

  const tracked = found.tracked;
  const untracked = paths.filter((path) => !tracked.has(path) && !found.uncertain.has(path));

  const ignored = await readUntrackedIgnored(checkout, untracked, options);

  return new Map(
    paths.map((path): [string, WrittenFileStatus] => {
      if (tracked.has(path)) {
        return [path, 'tracked'];
      }

      if (ignored === null || found.uncertain.has(path)) {
        return [path, 'unknown'];
      }

      return [path, ignored.has(path) ? 'untracked-ignored' : 'untracked'];
    }),
  );
}

const MAX_INDEX_BYTES = 67_108_864;

async function readTrackedPaths(
  checkout: Checkout,
  paths: readonly string[],
): Promise<TrackedPaths | null> {
  const indexPath = join(checkout.gitDir, 'index');

  const info = await stat(indexPath).catch((error: unknown) => error);

  // A checkout with no index file has no tracked path yet. An index that
  // cannot be read for another reason, such as a permission error, says
  // nothing about what it holds.
  if (!(info instanceof Stats)) {
    return isMissing(info) ? { tracked: new Set(), uncertain: new Set() } : null;
  }

  if (info.size > MAX_INDEX_BYTES) {
    return null;
  }

  const index = await readFile(indexPath).catch(() => null);

  return index === null ? null : parseTrackedPaths(index, paths);
}

function isMissing(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

const IGNORE_TIMEOUT_MS = 2000;

function readUntrackedIgnored(
  checkout: Checkout,
  untracked: readonly string[],
  options: Readonly<WrittenFilesOptions>,
): Promise<Set<string> | null> {
  const signal = createDeadlineSignal(IGNORE_TIMEOUT_MS, options.deadline);

  if (untracked.length === 0) {
    return Promise.resolve(new Set());
  }

  if (signal === null) {
    return Promise.resolve(null);
  }

  return readIgnoredPaths(checkout.worktree, untracked, {
    env: options.env,
    signal,
    ...(options.gitCommand === undefined ? {} : { command: options.gitCommand }),
  });
}
