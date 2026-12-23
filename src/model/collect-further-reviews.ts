import type { ReviewedRule } from '../types.ts';
import { collectBlockingRules } from './collect-blocking-rules.ts';
import type { DecisionRequest, DecisionResult } from './types.ts';

// The rules the user wrote that block beside the one the denial names. The judge
// rules on each, or clearing the named rule would clear rules it never saw. A
// hard rule holds on its own, so nothing needs a review beside one.
export function collectFurtherReviews(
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
    .filter((entry) => entry.rule.source !== 'shipped')
    .map((entry) => ({
      rule: entry.rule,
      basis: entry.answer.choice === 'block' ? 'matched' : 'unresolved',
      misreadClears: false,
    }));
}
