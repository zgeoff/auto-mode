import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { HostEnvironment } from '../config/types.ts';
import { loadCheckoutRemotes } from './load-checkout-remotes.ts';
import { readCheckout } from './read-checkout.ts';
import { runGit } from './run-git.ts';
import type { Checkout, CheckoutFacts, CheckoutReader } from './types.ts';

interface CheckoutFactsOptions {
  readonly stopDir?: string | undefined;
  readonly readCheckout?: CheckoutReader | undefined;
}

export async function loadCheckoutFacts(
  cwd: string,
  env: HostEnvironment['env'],
  options: Readonly<CheckoutFactsOptions> = {},
): Promise<CheckoutFacts> {
  const directory = resolve(cwd);
  const stopDir = options.stopDir === undefined ? undefined : resolve(options.stopDir);

  const found =
    options.readCheckout === undefined
      ? readCheckout(directory, env, stopDir)
      : options.readCheckout(directory, env);

  const checkout = await found;

  if (checkout === null) {
    return { cwd: directory, checkout, head: null, remotes: [] };
  }

  const [{ head, originHead }, remotes] = await Promise.all([
    readHeads(checkout, env),
    loadCheckoutRemotes(checkout.commonDir),
  ]);

  return {
    cwd: directory,
    checkout,
    head:
      head === null
        ? null
        : {
            branch: parseReference(head, 'refs/heads/'),
            defaultBranch:
              originHead === null ? null : parseReference(originHead, 'refs/remotes/origin/'),
          },
    remotes,
  };
}

interface Heads {
  readonly head: string | null;
  readonly originHead: string | null;
}

// A repository that keeps its refs in tables leaves this name in `HEAD`, and
// only Git can read the tables.
const TABLE_HEAD = 'ref: refs/heads/.invalid';

async function readHeads(
  checkout: Readonly<Checkout>,
  env: HostEnvironment['env'],
): Promise<Heads> {
  const [head, originHead] = await Promise.all([
    readFile(join(checkout.gitDir, 'HEAD'), 'utf8').catch(() => null),
    readFile(join(checkout.commonDir, 'refs', 'remotes', 'origin', 'HEAD'), 'utf8').catch(
      () => null,
    ),
  ]);

  if (head?.trim() !== TABLE_HEAD) {
    return { head, originHead };
  }

  const [tableHead, tableOriginHead] = await Promise.all([
    readTableReference(checkout.worktree, 'HEAD', env),
    readTableReference(checkout.worktree, 'refs/remotes/origin/HEAD', env),
  ]);

  return { head: tableHead ?? '', originHead: tableOriginHead };
}

const GIT_TIMEOUT_MS = 2000;

async function readTableReference(
  worktree: string,
  name: string,
  env: HostEnvironment['env'],
): Promise<string | null> {
  const result = await runGit(worktree, ['symbolic-ref', '--quiet', name], {
    env,
    signal: AbortSignal.timeout(GIT_TIMEOUT_MS),
  });

  return result.exitCode === 0 ? `ref: ${result.stdout}` : null;
}

function parseReference(content: string, prefix: string): string | null {
  const value = content.trim();
  const marker = `ref: ${prefix}`;

  if (!value.startsWith(marker)) {
    return null;
  }

  const branch = value.slice(marker.length);

  return branch !== '' && branch.length <= 256 && !/\s/u.test(branch) ? branch : null;
}
