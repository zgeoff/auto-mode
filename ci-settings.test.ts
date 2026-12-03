import { expect, test } from 'bun:test';
import { join } from 'node:path';
import * as z from 'zod';

async function setupTest() {
  const settingsText = await Bun.file(join(import.meta.dirname, '.github/ci.yml')).text();
  const manifest: unknown = await Bun.file(join(import.meta.dirname, 'package.json')).json();

  const settings = z
    .object({ scripts: z.array(z.string()).min(1) })
    .parse(Bun.YAML.parse(settingsText));

  const packageScripts = z.object({ scripts: z.record(z.string(), z.string()) }).parse(manifest);

  return { listed: settings.scripts, scripts: packageScripts.scripts };
}

test('it lists in .github/ci.yml only scripts that package.json holds', async () => {
  const ctx = await setupTest();

  expect(ctx.listed.filter((name) => !(name in ctx.scripts))).toStrictEqual([]);
});

// The build runs as its own listed script, so a test script that builds too builds twice.
test('it keeps the build out of the test script and runs it before the tests', async () => {
  const ctx = await setupTest();

  expect(ctx.scripts['test']).not.toContain('build');
  expect(ctx.listed.indexOf('build')).toBeLessThan(ctx.listed.indexOf('test'));
});
