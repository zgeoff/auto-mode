export type DecidingStage =
  | 'local'
  | 'containment'
  | 'bypass'
  | 'jev'
  | 'judge'
  | 'retry'
  | 'budget';

export interface DecisionRule {
  readonly name: string;
  readonly tier: 'hard' | 'soft';
  readonly source: 'shipped' | 'replacement' | 'configured';
  readonly text: string;
}

export type DenyBasis = 'matched' | 'unresolved';

export interface DeniedRule {
  readonly rule: DecisionRule;
  readonly basis: DenyBasis;
}

export interface ReviewedRule extends DeniedRule {
  readonly misreadClears: boolean;
}

export interface TaskScopeSummary {
  readonly worktrees: readonly string[];
  readonly branches: readonly string[];
  readonly pullRequests: readonly { readonly repository: string; readonly number: number }[];
}

interface RepositoryRemote {
  readonly name: string;
  readonly url: string;
}

export interface RepositoryContext {
  readonly cwd: string;
  readonly branch: string | null;
  readonly defaultBranch: string | null;
  readonly remotes?: readonly RepositoryRemote[] | undefined;
  readonly taskScope?: TaskScopeSummary | undefined;
}

export interface MCPServerFact {
  readonly name: string;
  readonly scope: 'user' | 'local' | 'project';
  readonly transport: 'stdio' | 'http' | 'sse' | 'ws';
  readonly host: string | null;
}

export interface NamedTarget {
  readonly kind: string;
  readonly target: string;
  readonly namedAs: string;
}

export interface ContainmentEvidence {
  readonly reason: string;
  readonly targets: readonly NamedTarget[];
}

export type WrittenFileStatus =
  | 'tracked'
  | 'untracked-ignored'
  | 'untracked'
  | 'no-repository'
  | 'unknown';

export interface WrittenFile {
  readonly path: string;
  readonly status: WrittenFileStatus;
}

// A file the action writes: the path as the action wrote it, and the absolute
// path it resolves to, or null for a word the shell expands when it runs.
export interface WriteTarget {
  readonly written: string;
  readonly path: string | null;
}

export interface JudgeEvidence extends DeniedRule {
  readonly writtenFiles?: readonly WrittenFile[] | undefined;
  readonly misreadClears?: boolean | undefined;
  readonly repositoryContext: RepositoryContext | null;
  readonly containment?: ContainmentEvidence | undefined;
}
