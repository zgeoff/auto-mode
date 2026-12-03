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
  const scripts = packageScripts.scripts;

  // The script and every script it runs through `bun run <name>`.
  const collectScriptTree = (root: string) => {
    const names = new Set<string>();

    const queue = [root];

    for (let name = queue.pop(); name !== undefined; name = queue.pop()) {
      if (!names.has(name)) {
        names.add(name);

        for (const match of (scripts[name] ?? '').matchAll(
          /\b(?:bun|npm|pnpm|yarn) run (?<target>[\w:-]+)/gu,
        )) {
          queue.push(match.groups?.['target'] ?? '');
        }
      }
    }

    return [...names];
  };

  return { listed: settings.scripts, scripts, collectScriptTree };
}

test('it lists in .github/ci.yml only scripts that package.json holds', async () => {
  const ctx = await setupTest();

  expect(ctx.listed.filter((name) => !(name in ctx.scripts))).toStrictEqual([]);
});

test('it runs the build before the tests in .github/ci.yml', async () => {
  const ctx = await setupTest();

  expect(ctx.listed).toContain('build');
  expect(ctx.listed).toContain('test');
  expect(ctx.listed.indexOf('build')).toBeLessThan(ctx.listed.indexOf('test'));
});

// The build runs as its own listed script, so a test that builds too builds twice.
test('it keeps the build out of the test script and every script it runs', async () => {
  const ctx = await setupTest();

  const names = ctx.collectScriptTree('test');

  expect(names).not.toContain('build');

  expect(
    names.map((name) => ctx.scripts[name] ?? '').filter((text) => /\btsdown\b/u.test(text)),
  ).toStrictEqual([]);
});
