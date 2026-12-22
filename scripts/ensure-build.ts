import { existsSync } from 'node:fs';
import { join } from 'node:path';

const artifact = join(import.meta.dirname, '..', 'dist', 'cli.js');

// CI builds once, as its own listed script, so the tests use that build. A fresh clone has none,
// and builds here.
if (!existsSync(artifact)) {
  const built = Bun.spawnSync(['bun', 'run', 'build'], {
    cwd: join(import.meta.dirname, '..'),
    stdout: 'inherit',
    stderr: 'inherit',
  });

  // exitCode is null when a signal ended the build, which would exit 0.
  process.exitCode = built.exitCode ?? 1;
}
