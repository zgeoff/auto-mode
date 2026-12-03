import * as z from 'zod';
import type { ProgramResult } from './run-program.ts';

export interface PublishFacts {
  readonly name: string;

  // The version in package.json of the commit the run tested.
  readonly version: string;

  // `npm view <name> versions dist-tags --json`.
  readonly registry: ProgramResult;
}

export type PublishAction =
  | { readonly kind: 'publish'; readonly latest: boolean; readonly reason: string }
  | { readonly kind: 'skip'; readonly reason: string }
  | { readonly kind: 'fail'; readonly reason: string };

const registrySchema = z.object({
  versions: z.array(z.string()),
  'dist-tags': z.object({ latest: z.string() }),
});

// A version that npm lacks publishes, so a rerun of a failed older release can still ship it. Only
// a version newer than npm's latest may become latest: npm publish moves latest to what it
// publishes, so an older version publishes under another dist-tag.
export function pickPublishAction(facts: Readonly<PublishFacts>): PublishAction {
  const registry = registrySchema.safeParse(parseJSON(facts.registry.stdout));

  if (facts.registry.exitCode !== 0 || !registry.success) {
    return {
      kind: 'fail',
      reason: `npm view ${facts.name} failed: ${formatOutput(facts.registry)}`,
    };
  }

  const spec = `${facts.name}@${facts.version}`;

  if (registry.data.versions.includes(facts.version)) {
    return { kind: 'skip', reason: `${spec} is on npm already` };
  }

  const latest = registry.data['dist-tags'].latest;

  if (Bun.semver.order(facts.version, latest) <= 0) {
    return {
      kind: 'publish',
      latest: false,
      reason: `${spec} is missing from npm and older than npm's latest, ${latest}`,
    };
  }

  return {
    kind: 'publish',
    latest: true,
    reason: `${spec} is newer than npm's latest, ${latest}, and missing`,
  };
}

function parseJSON(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function formatOutput(result: ProgramResult): string {
  const output = [result.stderr.trim(), result.stdout.trim()].filter((text) => text !== '');

  return `exit ${result.exitCode}${output.length === 0 ? '' : `: ${output.join('\n')}`}`;
}
