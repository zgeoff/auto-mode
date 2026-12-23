import { isProtectedBranch } from './is-protected-branch.ts';
import { PROTECTED_BRANCH_NAMES } from './protected-branch-names.ts';
import type { SharedBranchFacts } from './types.ts';

// Whether no task may own the branch: it is the default branch, a protected one,
// or, while the default is unknown, one with a common name for it.
export function isSharedBranch(branch: string, facts: Readonly<SharedBranchFacts>): boolean {
  return (
    branch === facts.defaultBranch ||
    (facts.defaultBranch === null && PROTECTED_BRANCH_NAMES.has(branch)) ||
    isProtectedBranch(branch, facts.protectedBranches ?? [])
  );
}
