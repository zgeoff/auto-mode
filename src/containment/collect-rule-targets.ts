import { hasOption } from './has-option.ts';
import type { OperandSelector, WriteRule } from './program-table.ts';
import type { ProgramCall } from './types.ts';

export function collectRuleTargets(
  rule: Readonly<WriteRule>,
  call: Readonly<ProgramCall>,
): string[] {
  return [
    ...call.options.flatMap((option) =>
      rule.options?.includes(option.name) === true && option.value !== undefined
        ? [option.value]
        : [],
    ),
    ...(rule.operands ?? []).flatMap((selector) => pickOperands(selector, rule, call)),
  ];
}

function pickOperands(
  selector: OperandSelector,
  rule: Readonly<WriteRule>,
  call: Readonly<ProgramCall>,
): readonly string[] {
  const operands = call.operands;
  const isNamed = hasOption(call, rule.options ?? []);

  if (selector === 'all') {
    return operands;
  }

  if (selector === 'first') {
    return operands.slice(0, 1);
  }

  if (selector === 'after-first') {
    return operands.slice(1);
  }

  if (selector === 'after-script') {
    return hasOption(call, rule.scriptOptions ?? []) ? operands : operands.slice(1);
  }

  if (isNamed) {
    return selector === 'sources' ? operands : [];
  }

  if (operands.length < 2) {
    return [];
  }

  return selector === 'destination' ? operands.slice(-1) : operands.slice(0, -1);
}
