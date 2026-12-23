import { realpath } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, sep } from 'node:path';
import { createDeadlineSignal } from '../config/create-deadline-signal.ts';
import type { KeyOptions } from '../config/types.ts';
import { probeLink } from '../git/probe-link.ts';
import { probePlantedRepository } from '../git/probe-planted-repository.ts';
import { probeTrackedPath } from '../git/probe-tracked-path.ts';
import type { ActionRequest } from '../request/types.ts';
import { classifyLocally } from './classify-locally.ts';
import type { LocalVerdict } from './classify-locally.ts';

// The local verdict on a command, after the files on disk bear out what its
// text claims.
export async function tryClassifyLocally(
  request: ActionRequest,
  options: Readonly<KeyOptions>,
): Promise<LocalVerdict> {
  const verdict = classifyLocally(request);

  if (verdict.kind === 'escalate') {
    return verdict;
  }

  const planted = await Promise.all(
    verdict.gitDirectories.map((changes) => probePlantedRepository(request.cwd, changes)),
  );

  const kept = await Promise.all(
    verdict.removedPaths.map((path) => probeKeptPath(request.cwd, path, options)),
  );

  return [...planted, ...kept].includes(true) ? { kind: 'escalate' } : verdict;
}

const GIT_TIMEOUT_MS = 2000;

// Whether a removal would reach past the working directory through a link, or
// take files that Git tracks.
async function probeKeptPath(
  cwd: string,
  path: string,
  options: Readonly<KeyOptions>,
): Promise<boolean> {
  const signal = createDeadlineSignal(GIT_TIMEOUT_MS, options);

  if (signal === null) {
    return true;
  }

  try {
    // Joining as text keeps `link/..` for the file system to resolve, as rm does.
    const absolute = isAbsolute(path) ? path : `${cwd}/${path}`;
    const named = absolute.replace(/(?:\/\.?)+$/u, '');

    const parent = await realpath(dirname(named));
    const root = await realpath(cwd);

    if (parent !== root && !parent.startsWith(`${root}${sep}`)) {
      return true;
    }

    const target = join(parent, basename(named));

    // A slash after a link's name makes rm empty the folder it points at.
    if (named !== absolute) {
      const isLink = await probeLink(target);

      if (isLink) {
        return true;
      }
    }

    return await probeTrackedPath(target, {
      env: options.runtime.host.env,
      signal,
    });
  } catch {
    return true;
  }
}
