import { collectShellCommands } from '../shell/collect-shell-commands.ts';
import { collectShellScripts } from '../shell/collect-shell-scripts.ts';
import { resolveShellPath } from '../shell/resolve-shell-path.ts';
import type { WriteTarget } from '../types.ts';
import { collectProgramTargets } from './collect-program-targets.ts';

interface WriteAction {
  readonly tool: string;
  readonly cwd: string;
  readonly input: Readonly<Record<string, unknown>>;
}

const FILE_WRITE_TOOLS: ReadonlySet<string> = new Set([
  'Edit',
  'MultiEdit',
  'Write',
  'NotebookEdit',
]);

// Every file the action writes by a path containment can name: a file tool's
// path, a shell redirection, and the paths a recognized program writes.
// `path` is null for a word the shell expands when it runs.
export function collectWriteTargets(action: Readonly<WriteAction>, home: string): WriteTarget[] {
  const filePath = action.input['file_path'] ?? action.input['notebook_path'];
  const command = action.input['command'];

  const targets = [
    ...(FILE_WRITE_TOOLS.has(action.tool) && typeof filePath === 'string'
      ? [toWriteTarget(action.cwd, filePath, home)]
      : []),
    ...(action.tool === 'Bash' && typeof command === 'string'
      ? collectCommandTargets(command, action.cwd, home)
      : []),
  ];

  return targets.filter(
    (target, index) =>
      targets.findIndex(
        (other) => other.written === target.written && other.path === target.path,
      ) === index,
  );
}

function toWriteTarget(directory: string | null, written: string, home: string): WriteTarget {
  return { written, path: resolveShellPath(directory, written, home) };
}

function collectCommandTargets(
  command: string,
  directory: string | null,
  home: string,
): WriteTarget[] {
  const entries = collectShellCommands(command, directory, home);
  const scripts = collectShellScripts(command);

  return entries.flatMap((entry, index) => {
    const [name, ...args] = entry.words;

    const redirected = entry.writeTargets.map((target) =>
      toWriteTarget(entry.directory, target, home),
    );

    const written =
      name === undefined || name === 'cd'
        ? []
        : collectProgramTargets(name, args, { directory: entry.directory, home }).map((found) =>
            toWriteTarget(found.directory, found.target, home),
          );

    const scripted = scripts
      .filter((script) => script.segment === index)
      .flatMap((script) => collectCommandTargets(script.text, entry.directory, home));

    return [redirected, written, scripted].flat();
  });
}
