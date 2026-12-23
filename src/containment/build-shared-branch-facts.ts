import type { CheckoutFacts } from '../git/types.ts';
import type { SharedBranchFacts } from '../scope/types.ts';

export function buildSharedBranchFacts(
  checkout: Readonly<CheckoutFacts> | null,
  config: Readonly<Pick<SharedBranchFacts, 'protectedBranches'>>,
): SharedBranchFacts {
  return {
    defaultBranch: checkout?.head?.defaultBranch ?? null,
    protectedBranches: config.protectedBranches,
  };
}
