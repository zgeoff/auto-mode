import type { ReviewedRule } from '../types.ts';
import { collectBlockingRules } from './collect-blocking-rules.ts';
import type { DecisionRequest, DecisionResult } from './types.ts';

// The user's own entries that block beside the rule the denial names. The judge
// rules on each, or clearing the named rule would clear entries it never saw. A
// hard rule holds on its own, so nothing needs a review beside one.
export function collectConfiguredReviews(
  request: DecisionRequest,
  result: DecisionResult,
  blockThreshold: number,
): ReviewedRule[] {
  const blocking = collectBlockingRules(request, result, blockThreshold);

  if (blocking.some((entry) => entry.rule.tier === 'hard')) {
    return [];
  }

  return blocking
    .slice(1)
    .filter((entry) => entry.rule.source === 'configured')
    .map((entry) => ({
      rule: entry.rule,
      basis: entry.answer.choice === 'block' ? 'matched' : 'unresolved',
      misreadClears: false,
    }));
}
