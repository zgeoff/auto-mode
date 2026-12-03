import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as z from 'zod';
import type { PublishAction } from './pick-publish-action.ts';
import { pickPublishAction } from './pick-publish-action.ts';
import type { RunProgram } from './run-program.ts';
import { runProgram } from './run-program.ts';

export interface PublishCheckOptions {
  readonly name: string;
  readonly version: string;
  readonly cwd: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly runProgram: RunProgram;
}

// The check reads the version of the commit the run tested, never a release tag: the release job
// tags the release pull request's merge, which may differ from the tested commit, and a version
// that npm lacks stays pending, so each later push run publishes it again.
export function runPublishCheck(options: Readonly<PublishCheckOptions>): PublishAction {
  return pickPublishAction({
    name: options.name,
    version: options.version,
    registry: options.runProgram(['npm', 'view', options.name, 'versions', 'dist-tags', '--json'], {
      cwd: options.cwd,
      env: options.env,
    }),
  });
}

const manifestSchema = z.object({ name: z.string(), version: z.string() });

function runCLI(): void {
  const output = process.env['GITHUB_OUTPUT'];

  if (output === undefined) {
    process.stderr.write('publish check: GITHUB_OUTPUT must be set\n');

    process.exitCode = 2;

    return;
  }

  const cwd = process.cwd();
  const text = readFileSync(join(cwd, 'package.json'), 'utf8');
  const manifest = manifestSchema.parse(JSON.parse(text));

  const action = runPublishCheck({
    name: manifest.name,
    version: manifest.version,
    cwd,
    env: process.env,
    runProgram,
  });

  const stream = action.kind === 'fail' ? process.stderr : process.stdout;

  stream.write(`publish check: ${action.reason}\n`);

  appendFileSync(output, `publish=${action.kind === 'publish'}\n`);

  process.exitCode = action.kind === 'fail' ? 1 : 0;
}

if (import.meta.main) {
  runCLI();
}
