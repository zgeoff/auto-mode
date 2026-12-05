import { expect, onTestFinished, test } from 'bun:test';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

async function setupTest() {
  const directory = await mkdtemp(join(tmpdir(), 'pack-npm-tarballs-'));

  onTestFinished(() => rm(directory, { recursive: true, force: true }));

  const stubs = join(directory, 'stubs');
  const root = join(directory, 'repo');
  const outputPath = join(directory, 'output');

  await mkdir(stubs);
  await mkdir(root);
  await writeFile(outputPath, '');
  await writeFile(join(root, 'package.json'), JSON.stringify({ name: 'demo', version: '2.1.0' }));

  // The stand-in bun logs its calls, fails the build when build-fails exists, and writes a tarball
  // that holds the word packed.
  await writeFile(
    join(stubs, 'bun'),
    `#!/usr/bin/env bash
echo "bun $*" >> "$(dirname "$0")/calls.log"
if [ "$1 $2" = "run build" ] && [ -f "$(dirname "$0")/build-fails" ]; then
  exit 1
fi
if [ "$1 $2" = "pm pack" ]; then
  echo packed > "$4/demo-2.1.0.tgz"
fi
`,
  );

  await chmod(join(stubs, 'bun'), 0o755);

  const run = () =>
    Bun.$`bash ${join(import.meta.dirname, 'pack-npm-tarballs.sh')}`
      .cwd(root)
      .env({
        ...process.env,
        PATH: `${stubs}:${process.env['PATH'] ?? ''}`,
        TARBALLS: join(directory, 'tarballs'),
        GITHUB_OUTPUT: outputPath,
      })
      .quiet()
      .nothrow();

  const readOutput = () => readFile(outputPath, 'utf8');
  const readCalls = () => readFile(join(stubs, 'calls.log'), 'utf8');
  const failBuild = () => writeFile(join(stubs, 'build-fails'), '');

  return { run, readOutput, readCalls, failBuild };
}

test('it builds and packs the root package and lists its tarball with the SHA-256', async () => {
  const ctx = await setupTest();
  const result = await ctx.run();

  const sha256 = new Bun.CryptoHasher('sha256').update('packed\n').digest('hex');

  const output = await ctx.readOutput();
  const calls = await ctx.readCalls();

  expect(result.exitCode).toBe(0);
  expect(calls).toStartWith('bun run build\n');

  expect(JSON.parse(output.replace(/^packed=/u, ''))).toStrictEqual([
    { folder: '.', name: 'demo', version: '2.1.0', file: 'demo/demo-2.1.0.tgz', sha256 },
  ]);
});

test('it packs nothing and fails when the build fails', async () => {
  const ctx = await setupTest();

  await ctx.failBuild();

  const result = await ctx.run();
  const calls = await ctx.readCalls();
  const output = await ctx.readOutput();

  expect(result.exitCode).not.toBe(0);
  expect(calls).not.toContain('pm pack');
  expect(output).toBe('');
});
