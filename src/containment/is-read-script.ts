const VALUE_OPTIONS: ReadonlySet<string> = new Set([
  '--prefix',
  '--cwd',
  '--dir',
  '-C',
  '--filter',
  '-F',
  '--workspace',
]);

const CODE_FILE = /\.[cm]?[jt]sx?$/u;

// Whether the words after `npm`, `pnpm`, `yarn` or `bun` run a script that only
// checks or installs, so a `deploy` in them names what it reads. An option this
// list doesn't know may take the next word, so the script after it stays unknown.
export function isReadScript(words: readonly string[]): boolean {
  let start = 0;

  while (words[start]?.startsWith('-') === true) {
    const option = words[start] ?? '';

    if (!VALUE_OPTIONS.has(option) && !VALUE_OPTIONS.has(option.split('=')[0] ?? '')) {
      return false;
    }

    start += VALUE_OPTIONS.has(option) ? 2 : 1;
  }

  const isRun = words[start] === 'run';

  start += isRun ? 1 : 0;

  const [script = '', ...args] = words.slice(start);
  const named = args.filter((word) => word.includes('deploy'));

  if (script.includes('deploy')) {
    return false;
  }

  if (/^(?:check|format|lint|typecheck)(?::|$)/u.test(script)) {
    return true;
  }

  // `bun test` runs any code file it is given by name.
  if (/^test(?::|$)/u.test(script)) {
    return named.every((word) => !CODE_FILE.test(word) || /\.(?:spec|test)\.\w+$/u.test(word));
  }

  // An install from a path or a URL runs that package's own scripts.
  return (
    !isRun &&
    /^(?:add|i|install|remove)$/u.test(script) &&
    named.every((word) => !/^[./~]|:/u.test(word))
  );
}
