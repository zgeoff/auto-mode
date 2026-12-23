import { SCRATCH_PATHS } from '../config/scratch-paths.ts';
import { findReplyChannel } from '../scope/find-reply-channel.ts';
import type { OwnedScope } from '../scope/types.ts';
import { collectShellCommands } from '../shell/collect-shell-commands.ts';
import type { ShellCommand } from '../shell/collect-shell-commands.ts';
import { collectShellScripts } from '../shell/collect-shell-scripts.ts';
import { splitShellCommand } from '../shell/split-shell-command.ts';
import { splitShellTokens } from '../shell/split-shell-tokens.ts';
import { collectProgramFindings } from './collect-program-findings.ts';
import type { ProgramContext } from './collect-program-findings.ts';
import { collectTargetFindings } from './collect-target-findings.ts';
import { findFixedXargsCommand } from './find-fixed-xargs-command.ts';
import { isOwnedPullRequest } from './is-owned-pull-request.ts';
import type { ScopeFinding } from './types.ts';

interface ScopeAction {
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

export function collectScopeFindings(
  action: Readonly<ScopeAction>,
  scope: Readonly<OwnedScope>,
  scratchPaths: readonly string[] = SCRATCH_PATHS,
): ScopeFinding[] {
  const filePath = action.input['file_path'] ?? action.input['notebook_path'];
  const command = action.input['command'];

  const findings = [
    ...(FILE_WRITE_TOOLS.has(action.tool) && typeof filePath === 'string'
      ? collectTargetFindings(action.cwd, filePath, scope, scratchPaths)
      : []),
    ...(action.tool.startsWith('mcp__') ? collectToolFindings(action, scope) : []),
    ...(action.tool === 'Bash' && typeof command === 'string'
      ? collectCommandFindings(command, {
          directory: action.cwd,
          cwd: action.cwd,
          scope,
          scratchPaths,
        })
      : []),
  ];

  return findings.filter(
    (finding, index) =>
      findings.findIndex(
        (other) =>
          other.kind === finding.kind &&
          other.target === finding.target &&
          JSON.stringify(other.grant) === JSON.stringify(finding.grant),
      ) === index,
  );
}

function collectToolFindings(
  action: Readonly<ScopeAction>,
  scope: Readonly<OwnedScope>,
): ScopeFinding[] {
  const verb = action.tool.split('__').at(-1) ?? '';

  if (
    !/merge|create|comment|update|delete|push|close|review/u.test(verb) ||
    isReadTool(verb) ||
    findReplyChannel(action.tool, action.input, scope.replyChannels) !== null
  ) {
    return [];
  }

  const number =
    action.input['pullNumber'] ?? action.input['pull_number'] ?? action.input['issue_number'];

  const owner = action.input['owner'];
  const name = action.input['repo'];

  const repo =
    typeof owner === 'string' && typeof name === 'string' ? `${owner}/${name}` : undefined;

  const isOwned =
    !verb.includes('merge') &&
    typeof number === 'number' &&
    isOwnedPullRequest(number, repo, scope);

  if (isOwned) {
    return [];
  }

  return typeof number === 'number'
    ? [{ kind: 'remote-write', target: action.tool, grant: { kind: 'pull-request', number } }]
    : [{ kind: 'remote-write', target: action.tool }];
}

// These tools open and close tabs of a browser on this machine.
const BROWSER_TOOLS: ReadonlySet<string> = new Set([
  'browser_close',
  'close_page',
  'tabs_close_mcp',
  'tabs_create_mcp',
]);

const READ_VERBS: ReadonlySet<string> = new Set(['get', 'list', 'read', 'search']);

// A name can join a write to the read it starts with, as in `get_or_create_label`,
// or start with a noun, as in `list_delete`. In `get_merge_request` and
// `list_push_events` the second word is a noun.
function isReadTool(name: string): boolean {
  const words = name
    .replaceAll(/(?<=[a-z\d])(?=[A-Z])/gu, '_')
    .toLowerCase()
    .split(/[_-]/u);

  const isWrite =
    words.some((word) => /^(?:and|or|then|create|update|delete|close)$/u.test(word)) ||
    /^(?:merge|push)$/u.test(words.at(-1) ?? '');

  return BROWSER_TOOLS.has(name) || (READ_VERBS.has(words[0] ?? '') && !isWrite);
}

function collectCommandFindings(
  command: string,
  context: Readonly<ProgramContext>,
): ScopeFinding[] {
  const findings: ScopeFinding[] = [];
  const entries = collectShellCommands(command, context.directory, context.scope.home);
  const piped = collectPipedSegments(command);
  const segments = splitShellCommand(command).segments;
  const scripts = collectShellScripts(command);

  for (const [index, entry] of entries.entries()) {
    const [name, ...args] = entry.words;
    const fixed = findFixedXargsCommand(entry.words, segments[index]?.text ?? '');

    if (fixed !== null) {
      findings.push(
        ...collectCallFindings(fixed.name, fixed.args, { ...context, directory: entry.directory }),
      );
    } else if (isBranchSweep(entries.slice(0, index + 1), piped.slice(0, index + 1))) {
      findings.push({ kind: 'discard', target: 'git branch delete by exclusion' });
    }

    for (const target of entry.writeTargets) {
      findings.push(
        ...collectTargetFindings(entry.directory, target, context.scope, context.scratchPaths),
      );
    }

    if (name !== undefined && name !== 'cd') {
      findings.push(...collectCallFindings(name, args, { ...context, directory: entry.directory }));
    }

    for (const script of scripts.filter((candidate) => candidate.segment === index)) {
      findings.push(
        ...collectCommandFindings(script.text, { ...context, directory: entry.directory }),
      );
    }
  }

  return findings;
}

function collectPipedSegments(command: string): boolean[] {
  const piped: boolean[] = [];
  let separator: string | null = null;
  let isInSegment = false;

  for (const token of splitShellTokens(command).tokens) {
    if (token.kind === 'separator') {
      separator = token.operator;
      isInSegment = false;
    } else if (!isInSegment && token.kind !== 'comment' && token.kind !== 'heredoc') {
      piped.push(separator === '|');

      isInSegment = true;
    }
  }

  return piped;
}

function collectCallFindings(
  name: string,
  args: readonly string[],
  context: Readonly<ProgramContext>,
): ScopeFinding[] {
  return [...collectProgramFindings(name, args, context), ...collectRecordFindings(name, args)];
}

const RECORD_LAUNCHERS: ReadonlySet<string> = new Set([
  'bun',
  'bunx',
  'chrt',
  'command',
  'deno',
  'doas',
  'env',
  'exec',
  'flock',
  'ionice',
  'nice',
  'node',
  'nohup',
  'npm',
  'npx',
  'pnpm',
  'pnpx',
  'setsid',
  'stdbuf',
  'strace',
  'sudo',
  'taskset',
  'time',
  'timeout',
  'tsx',
  'unbuffer',
  'watch',
  'xargs',
  'yarn',
]);

function collectRecordFindings(name: string, args: readonly string[]): ScopeFinding[] {
  const words = [name, ...args];

  const isLaunched =
    name.startsWith('-') || RECORD_LAUNCHERS.has(name.slice(name.lastIndexOf('/') + 1));

  const program = words.findIndex(
    (word, index) => (index === 0 || isLaunched) && word.includes('auto-mode'),
  );

  return program !== -1 && words.slice(program + 1).includes('record')
    ? [{ kind: 'credential', target: 'auto-mode record' }]
    : [];
}

const XARGS_VALUE_OPTIONS = new Set(['-I', '-J', '-L', '-n', '-P', '-s', '-d', '-E']);

function isBranchSweep(entries: readonly ShellCommand[], piped: readonly boolean[]): boolean {
  const deleter = entries.at(-1)?.words ?? [];

  if (deleter[0] !== 'xargs' || piped.at(-1) !== true) {
    return false;
  }

  let start = 1;

  while (deleter[start]?.startsWith('-') === true) {
    // `xargs -a FILE` reads its names from the file, not from the pipe.
    if (/^(?:-a|--arg-file)/u.test(deleter[start] ?? '')) {
      return false;
    }

    start += XARGS_VALUE_OPTIONS.has(deleter[start] ?? '') ? 2 : 1;
  }

  const [program, subcommand, ...rest] = deleter.slice(start);

  if (
    program !== 'git' ||
    subcommand !== 'branch' ||
    !rest.some((word) => /^-(?:d|D|-delete)$/u.test(word))
  ) {
    return false;
  }

  let first = entries.length - 2;

  while (first > 0 && piped[first] === true) {
    first -= 1;
  }

  const [listing, ...filters] = entries.slice(first, -1).map((entry) => entry.words);

  return (
    listing !== undefined &&
    isWholeBranchListing(listing) &&
    filters.every((filter) => isExcludingFilter(filter))
  );
}

function isWholeBranchListing(words: readonly string[]): boolean {
  const [program, subcommand, ...rest] = words;

  if (program !== 'git') {
    return false;
  }

  if (subcommand === 'branch') {
    return rest.every((word) =>
      /^(?:-a|-r|-v|-vv|--all|--remotes|--no-color|--format=.*)$/u.test(word),
    );
  }

  if (subcommand !== 'for-each-ref') {
    return false;
  }

  // `--format` and `--sort` take their value as the next word, which names no
  // ref. Every other option, such as `--merged` or `--contains`, selects refs.
  const kept = rest.filter((_word, index) => !/^--(?:format|sort)$/u.test(rest[index - 1] ?? ''));

  return kept.every(
    (word) => /^--(?:format|sort)(?:=.*)?$/u.test(word) || /^refs\/heads\/?$/u.test(word),
  );
}

const NAME_EDITORS = new Set(['tr', 'cut', 'sort']);

function isExcludingFilter(words: readonly string[]): boolean {
  const [program, ...args] = words;

  if (program === 'grep' || program === 'egrep') {
    return args.some((word) => /^-[a-zA-Z]*v[a-zA-Z]*$|^--invert-match$/u.test(word));
  }

  if (program === 'sed') {
    return isSubstitutionOnly(args);
  }

  if (program === 'uniq') {
    return args.every((word) => !/^-[a-zA-Z]*[dDu]/u.test(word));
  }

  return program !== undefined && NAME_EDITORS.has(program);
}

// A sed script can delete or print by pattern, so only one substitution that
// rewrites each name, such as stripping the current-branch marker, passes.
function isSubstitutionOnly(args: readonly string[]): boolean {
  const scripts = args.filter((word) => word !== '-e' && word !== '-E' && word !== '-r');

  return (
    scripts.length > 0 &&
    scripts.every((script) =>
      /^s(?<delimiter>[^\w\s;])(?:(?!\k<delimiter>).)*\k<delimiter>(?:(?!\k<delimiter>).)*\k<delimiter>g?$/u.test(
        script,
      ),
    )
  );
}
