import { toRepositorySlug } from '../git/to-repository-slug.ts';
import type { OwnedScope } from '../scope/types.ts';
import { isUnresolvedWord } from '../shell/is-unresolved-word.ts';
import { collectAppliedRules } from './collect-applied-rules.ts';
import type { AppliedProgram } from './collect-applied-rules.ts';
import { collectRuleTargets } from './collect-rule-targets.ts';
import { collectTargetFindings } from './collect-target-findings.ts';
import { findProgramEntry } from './find-program-entry.ts';
import { hasOption } from './has-option.ts';
import { isInScope } from './is-in-scope.ts';
import { isOwnedPullRequest } from './is-owned-pull-request.ts';
import { PROGRAM_TABLE } from './program-table.ts';
import type { ProgramEntry, RuleFinding, WriteRule } from './program-table.ts';
import type { CreatedBranch, ProgramCall, ScopeFinding } from './types.ts';

export interface ProgramContext {
  readonly directory: string | null;
  readonly cwd: string;
  readonly scope: Readonly<OwnedScope>;
  readonly scratchPaths: readonly string[];

  // The branches that earlier parts of the command create, which a push from the
  // same directory may name.
  readonly createdBranches?: readonly CreatedBranch[];

  // The one of them that is certainly checked out now.
  readonly newBranch?: string | null | undefined;

  // Whether an earlier part of the command may have checked out another branch.
  readonly isBranchSwitched?: boolean;

  readonly isForgeRedirected?: boolean;
}

export function collectProgramFindings(
  name: string,
  args: readonly string[],
  context: Readonly<ProgramContext>,
  table: Readonly<Record<string, ProgramEntry>> = PROGRAM_TABLE,
): ScopeFinding[] {
  const entry = findProgramEntry(table, name);

  return entry === undefined
    ? []
    : collectEntryFindings(
        { entry, command: [name], words: args },
        { ...context, call: [name, ...args] },
      );
}

interface EntryContext extends ProgramContext {
  readonly call: readonly string[];
}

function collectEntryFindings(
  program: Readonly<AppliedProgram>,
  context: Readonly<EntryContext>,
): ScopeFinding[] {
  return collectAppliedRules(program, { ...context, home: context.scope.home }).flatMap((applied) =>
    collectRuleFindings(applied.rule, applied.call, applied.command, {
      ...context,
      directory: applied.directory,
    }),
  );
}

function collectRuleFindings(
  rule: Readonly<WriteRule>,
  call: Readonly<ProgramCall>,
  command: readonly string[],
  context: Readonly<EntryContext>,
): ScopeFinding[] {
  const finding =
    rule.finding === undefined ? null : buildFinding(rule.finding, command, call, context.call);

  const directory = context.directory;

  if (rule.directory === true) {
    return directory === null || isInScope(directory, context.scope, context.scratchPaths)
      ? []
      : [{ kind: 'path', target: directory }];
  }

  if (rule.options === undefined && rule.operands === undefined) {
    return finding === null ? [] : [finding];
  }

  const targets = collectRuleTargets(rule, call);
  const written = targets.length === 0 && rule.whenNone !== undefined ? [rule.whenNone] : targets;

  return collectRoleFindings(rule, written, { finding, call, context });
}

function buildFinding(
  finding: Readonly<RuleFinding>,
  command: readonly string[],
  call: Readonly<ProgramCall>,
  words: readonly string[],
): ScopeFinding {
  const quoted = {
    call: words,
    operand: [...command, ...call.operands.slice(0, 1)],
    command,
  };

  return {
    kind: finding.kind,
    target: finding.target ?? quoted[finding.quote ?? 'command'].join(' '),
  };
}

interface RoleFindingOptions {
  readonly finding: ScopeFinding | null;
  readonly call: Readonly<ProgramCall>;
  readonly context: Readonly<EntryContext>;
}

// A new local name can still be another person's branch on the remote, so a push
// that deletes or overwrites it there needs a branch the task owned before. Git
// takes a long option by any prefix that is not ambiguous.
const OVERWRITE_OPTIONS = [/^-[a-zA-Z]*[df]/u, /^--(?:de|fo(?!l))/u];

function collectRoleFindings(
  rule: Readonly<WriteRule>,
  targets: readonly string[],
  options: Readonly<RoleFindingOptions>,
): ScopeFinding[] {
  const context = options.context;
  const scope = context.scope;

  const resolve = (target: string): ScopeFinding[] =>
    collectTargetFindings(context.directory, target, scope, context.scratchPaths);

  const role = rule.role ?? 'path';

  if (role === 'path') {
    return targets.flatMap((target) => resolve(target));
  }

  if (role === 'branch') {
    return targets
      .filter((branch) => !scope.branches.includes(branch))
      .map((branch) => ({ kind: 'branch', target: branch, grant: { kind: 'branch' } }));
  }

  if (role === 'remote') {
    return targets
      .filter((remote) => !isUnresolvedWord(remote) && !isOwnedRemote(remote, scope))
      .map((remote) => ({ kind: 'remote-write', target: remote }));
  }

  if (role === 'refspec') {
    const isHere = context.directory === context.cwd;
    const current = isHere ? (context.newBranch ?? scope.currentBranch) : null;
    const canUseCreated = !hasOption(options.call, OVERWRITE_OPTIONS);

    const created = (context.createdBranches ?? [])
      .filter((branch) => canUseCreated && branch.directory === context.directory)
      .map((branch) => branch.name);

    return targets.flatMap((refspec) => {
      const isOverwrite = /^[+:]/u.test(refspec);
      const owned = isOverwrite ? scope.branches : [...scope.branches, ...created];

      return collectRefspecFindings(refspec, current, owned);
    });
  }

  return options.finding === null
    ? []
    : collectNamedFindings(role, rule, targets, {
        finding: options.finding,
        call: options.call,
        context,
      });
}

function isOwnedRemote(remote: string, scope: Readonly<OwnedScope>): boolean {
  if (scope.remotes.some((entry) => entry.name === remote)) {
    return true;
  }

  const slug = toRepositorySlug(remote);

  return slug !== null && scope.remotes.some((entry) => toRepositorySlug(entry.url) === slug);
}

function collectRefspecFindings(
  refspec: string,
  current: string | null,
  owned: readonly string[],
): ScopeFinding[] {
  const destination = (refspec.split(':').at(-1) ?? refspec).replace(/^\+/u, '');
  const named = destination.replace(/^refs\/heads\//u, '');
  const branch = named === 'HEAD' ? current : named;

  return branch === null ||
    isUnresolvedWord(branch) ||
    branch.startsWith('refs/tags/') ||
    owned.includes(branch)
    ? []
    : [{ kind: 'branch', target: branch, grant: { kind: 'branch' } }];
}

type NamedRole =
  | 'remote-path'
  | 'url'
  | 'remote-command'
  | 'commit'
  | 'pull-request'
  | 'pull-request-merge'
  | 'forge-path';

interface NamedFindingOptions {
  readonly finding: ScopeFinding;
  readonly call: Readonly<ProgramCall>;
  readonly context: Readonly<EntryContext>;
}

function collectNamedFindings(
  role: NamedRole,
  rule: Readonly<WriteRule>,
  targets: readonly string[],
  options: Readonly<NamedFindingOptions>,
): ScopeFinding[] {
  const finding = options.finding;
  const context = options.context;

  if (role === 'remote-path') {
    return targets.flatMap((target) =>
      /^[^/]+:/u.test(target)
        ? [finding]
        : collectTargetFindings(context.directory, target, context.scope, context.scratchPaths),
    );
  }

  if (role === 'url') {
    return isLocalUpload(targets) ? [] : [finding];
  }

  if (role === 'remote-command') {
    return isRemoteRead(targets, rule.reads ?? []) ? [] : [finding];
  }

  if (role === 'commit') {
    // A hard reset onto another commit drops the commits after it and every
    // uncommitted change, and the text cannot tell whose work those were.
    return targets
      .filter((commit) => commit !== 'HEAD' && commit !== '@' && !isUnresolvedWord(commit))
      .map((commit) => ({ kind: finding.kind, target: `${finding.target} ${commit}` }));
  }

  if (role === 'pull-request' || role === 'pull-request-merge') {
    return collectPullRequestFindings(rule, targets[0], {
      finding,
      call: options.call,
      context,
    });
  }

  return collectForgeFindings(rule, targets[0] ?? '', finding, context.scope);
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '0.0.0.0']);

function isLocalUpload(words: readonly string[]): boolean {
  const hosts = words
    .filter((word) => /^(?:https?:\/\/|localhost\b|127\.)/u.test(word))
    .map(
      (word) =>
        /^(?:https?:\/\/)?(?<host>\[[^\]]+\]|[^/:?#\s]+)/u
          .exec(word)
          ?.groups?.['host']?.toLowerCase() ?? '',
    );

  return hosts.length > 0 && hosts.every((host) => LOCAL_HOSTS.has(host));
}

function isRemoteRead(words: readonly string[], reads: readonly string[]): boolean {
  const [host, ...remote] = words;

  if (host === undefined) {
    return true;
  }

  const command = remote.join(' ');
  const [program] = command.trim().split(/\s+/u);

  return reads.includes(program ?? '') && !/[;&|<>`\n\r]|\$\(/u.test(command);
}

interface PullRequestFindingOptions {
  readonly finding: ScopeFinding;
  readonly call: Readonly<ProgramCall>;
  readonly context: Readonly<EntryContext>;
}

// gh selects the pull request by its first word: a number, a URL, which names
// its repository, or a branch. Without the word, gh takes the checked-out
// branch's. It looks a branch up from the directory it runs in.
function collectPullRequestFindings(
  rule: Readonly<WriteRule>,
  selector: string | undefined,
  options: Readonly<PullRequestFindingOptions>,
): ScopeFinding[] {
  const repoOptions = rule.repoOptions ?? [];

  const url = /^https?:\/\/(?<repo>[^/]+\/[^/]+\/[^/]+)\/pull\/(?<number>\d+)(?:[/?#]|$)/u.exec(
    selector ?? '',
  )?.groups;

  const repo =
    url?.['repo'] ??
    options.call.options.findLast((option) => repoOptions.includes(option.name))?.value;

  let number = Number.NaN;

  if (url !== undefined) {
    number = Number(url['number']);
  } else if (selector !== undefined && /^#?\d+$/u.test(selector)) {
    number = Number(selector.replace('#', ''));
  }

  const context = options.context;
  const isHere = context.directory === context.cwd;
  const checkedOut = context.isBranchSwitched === true ? null : context.scope.currentBranch;
  const branch = isHere ? (selector ?? checkedOut) : null;
  const wanted = Number.isNaN(number) ? branch : number;
  const hasHost = repo !== undefined && repo.split('/').length === 3;
  const isRedirected = context.isForgeRedirected === true && !hasHost;

  if (
    rule.role === 'pull-request' &&
    wanted !== null &&
    !isRedirected &&
    isOwnedPullRequest(wanted, repo, context.scope)
  ) {
    return [];
  }

  return Number.isInteger(number) && !hasOption(options.call, rule.ungrantFlags ?? [])
    ? [{ ...options.finding, grant: { kind: 'pull-request', number } }]
    : [options.finding];
}

function collectForgeFindings(
  rule: Readonly<WriteRule>,
  path: string,
  finding: ScopeFinding,
  scope: Readonly<OwnedScope>,
): ScopeFinding[] {
  const pull = /^\/?repos\/(?<repo>[^/]+\/[^/]+)\/(?:pulls|issues)\/(?<number>\d+)(?:\/|$)/u.exec(
    path,
  )?.groups;

  if (
    pull !== undefined &&
    isOwnedPullRequest(Number(pull['number']), pull['repo'] ?? '', scope) &&
    !path.includes('/merge')
  ) {
    return [];
  }

  const isCredential = rule.credentialPattern?.test(path) === true;

  return [
    {
      kind: isCredential ? 'credential' : finding.kind,
      target: `${finding.target} ${path}`,
    },
  ];
}
