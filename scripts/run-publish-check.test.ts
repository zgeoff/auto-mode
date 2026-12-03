import { expect, onTestFinished, test } from 'bun:test';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildStubProgram } from '../src/test-utils/build-stub-program.ts';
import { runPublishCheck } from './run-publish-check.ts';

async function setupTest(npmAnswer: string) {
  const directory = await mkdtemp(join(tmpdir(), 'publish-check-'));

  onTestFinished(() => rm(directory, { recursive: true, force: true }));

  const bin = join(directory, 'bin');

  await mkdir(bin);
  await writeFile(join(directory, 'package.json'), '{"name":"widget","version":"2.4.0"}\n');
  await writeFile(join(bin, 'npm'), `#!/bin/sh\nprintf '%s' '${npmAnswer}'\n`);
  await chmod(join(bin, 'npm'), 0o755);

  const run = (env: Readonly<Record<string, string>>) =>
    Bun.$`${process.execPath} ${join(import.meta.dirname, 'run-publish-check.ts')}`
      .cwd(directory)
      .env({ PATH: `${bin}:${process.env['PATH'] ?? ''}`, HOME: directory, ...env })
      .quiet()
      .nothrow();

  return { output: join(directory, 'output'), run };
}

test('it asks npm which versions the package holds', () => {
  const program = buildStubProgram({
    'npm view widget versions dist-tags --json': [
      {
        exitCode: 0,
        stdout: '{"versions":["2.3.0"],"dist-tags":{"latest":"2.3.0"}}',
        stderr: '',
      },
    ],
  });

  const action = runPublishCheck({
    name: 'widget',
    version: '2.4.0',
    cwd: '/repo',
    env: {},
    runProgram: program,
  });

  expect(action.kind).toBe('publish');

  expect(program).toHaveBeenCalledWith(
    ['npm', 'view', 'widget', 'versions', 'dist-tags', '--json'],
    {
      cwd: '/repo',
      env: {},
    },
  );
});

test('it writes publish=true and exits 0 as a script when npm lacks the version', async () => {
  const ctx = await setupTest('{"versions":["2.3.0"],"dist-tags":{"latest":"2.3.0"}}');
  const result = await ctx.run({ GITHUB_OUTPUT: ctx.output });
  const output = await readFile(ctx.output, 'utf8');

  expect(result.exitCode).toBe(0);
  expect(output).toBe('publish=true\n');
});

test('it writes publish=false and exits 0 as a script when npm holds the version', async () => {
  const ctx = await setupTest('{"versions":["2.3.0","2.4.0"],"dist-tags":{"latest":"2.4.0"}}');
  const result = await ctx.run({ GITHUB_OUTPUT: ctx.output });
  const output = await readFile(ctx.output, 'utf8');

  expect(result.exitCode).toBe(0);
  expect(output).toBe('publish=false\n');
  expect(result.stdout.toString()).toBe('publish check: widget@2.4.0 is on npm already\n');
});

test('it writes publish=false and exits 1 as a script when npm cannot answer', async () => {
  const ctx = await setupTest('not json');
  const result = await ctx.run({ GITHUB_OUTPUT: ctx.output });
  const output = await readFile(ctx.output, 'utf8');

  expect(result.exitCode).toBe(1);
  expect(output).toBe('publish=false\n');
});

test('it exits 2 as a script when GITHUB_OUTPUT is not set', async () => {
  const ctx = await setupTest('{}');
  const result = await ctx.run({});

  expect(result.exitCode).toBe(2);
  expect(result.stderr.toString()).toBe('publish check: GITHUB_OUTPUT must be set\n');
});
