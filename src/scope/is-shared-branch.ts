import { isProtectedBranch } from './is-protected-branch.ts';
import { PROTECTED_BRANCH_NAMES } from './protected-branch-names.ts';
import type { SharedBranchFacts } from './types.ts';

export function isSharedBranch(branch: string, facts: Readonly<SharedBranchFacts>): boolean {
  return (
    branch === facts.defaultBranch ||
    (facts.defaultBranch === null && PROTECTED_BRANCH_NAMES.has(branch)) ||
    isProtectedBranch(branch, facts.protectedBranches ?? [])
  );
}
