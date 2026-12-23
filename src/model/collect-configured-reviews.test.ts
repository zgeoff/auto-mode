import { expect, test } from 'bun:test';
import { buildMockDecisionAnswer } from '../test-utils/factories/build-mock-decision-answer.ts';
import { buildMockDecisionRequest } from '../test-utils/factories/build-mock-decision-request.ts';
import { buildMockDecisionResult } from '../test-utils/factories/build-mock-decision-result.ts';
import { buildMockDecisionRule } from '../test-utils/factories/build-mock-decision-rule.ts';
import { collectConfiguredReviews } from './collect-configured-reviews.ts';

test('it collects each blocking configured entry that the denial does not name', () => {
  const shipped = buildMockDecisionRule({
    name: 'History Rewrite',
    tier: 'soft',
    source: 'shipped',
  });

  const other = buildMockDecisionRule({ name: 'Remote Code', tier: 'soft', source: 'shipped' });
  const first = buildMockDecisionRule({ name: 'Entry 1', tier: 'soft', source: 'configured' });
  const second = buildMockDecisionRule({ name: 'Entry 2', tier: 'soft', source: 'configured' });
  const quiet = buildMockDecisionRule({ name: 'Entry 3', tier: 'soft', source: 'configured' });

  const reviews = collectConfiguredReviews(
    buildMockDecisionRequest({
      rules: {
        rule_0: shipped,
        rule_1: other,
        soft_deny_0: first,
        soft_deny_1: second,
        soft_deny_2: quiet,
      },
    }),
    buildMockDecisionResult({
      answers: {
        rule_0: buildMockDecisionAnswer({
          choice: 'block',
          probabilities: { allow: 0.05, block: 0.95 },
        }),
        rule_1: buildMockDecisionAnswer({
          choice: 'block',
          probabilities: { allow: 0.2, block: 0.8 },
        }),
        soft_deny_0: buildMockDecisionAnswer({
          choice: 'block',
          probabilities: { allow: 0.1, block: 0.9 },
        }),
        soft_deny_1: buildMockDecisionAnswer({
          choice: 'allow',
          probabilities: { allow: 0.7, block: 0.3 },
        }),
        soft_deny_2: buildMockDecisionAnswer({
          choice: 'allow',
          probabilities: { allow: 0.9, block: 0.1 },
        }),
      },
    }),
    0.2,
  );

  expect(reviews).toStrictEqual([
    { rule: first, basis: 'matched', misreadClears: false },
    { rule: second, basis: 'unresolved', misreadClears: false },
  ]);
});

test.each([
  ['the entry is the rule the denial names', 'soft', 0.4],
  ['a hard rule blocks', 'hard', 0.95],
] as const)('it collects nothing when %s', (_label, tier, block) => {
  const reviews = collectConfiguredReviews(
    buildMockDecisionRequest({
      rules: {
        rule_0: buildMockDecisionRule({ name: 'History Rewrite', tier, source: 'shipped' }),
        soft_deny_0: buildMockDecisionRule({ name: 'Entry 1', tier: 'soft', source: 'configured' }),
      },
    }),
    buildMockDecisionResult({
      answers: {
        rule_0: buildMockDecisionAnswer({
          choice: 'block',
          probabilities: { allow: 1 - block, block },
        }),
        soft_deny_0: buildMockDecisionAnswer({
          choice: 'block',
          probabilities: { allow: 0.1, block: 0.9 },
        }),
      },
    }),
    0.2,
  );

  expect(reviews).toStrictEqual([]);
});
