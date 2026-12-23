import type { ProgramEntry } from './program-table.ts';

type ScopeGrant =
  | { readonly kind: 'path' | 'branch' }
  | { readonly kind: 'pull-request'; readonly number: number };

export interface ScopeFinding {
  readonly kind: 'path' | 'branch' | 'remote-write' | 'credential' | 'prune' | 'discard';
  readonly target: string;
  readonly grant?: ScopeGrant;
}

export interface CallOption {
  readonly name: string;
  readonly value: string | undefined;
}

export interface ProgramCall {
  readonly options: readonly CallOption[];
  readonly operands: readonly string[];
  readonly directory: string | null;
  readonly subcommand: {
    readonly name: string;
    readonly entry: ProgramEntry;
    readonly words: readonly string[];
  } | null;
}

export interface CreatedBranch {
  readonly name: string;
  readonly directory: string | null;
}
