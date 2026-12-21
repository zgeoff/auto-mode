import type { OptionPattern } from './program-table.ts';
import type { ProgramCall } from './types.ts';

export function hasOption(
  call: Readonly<ProgramCall>,
  patterns: readonly OptionPattern[],
): boolean {
  return call.options.some((option) =>
    patterns.some((pattern) =>
      typeof pattern === 'string' ? option.name === pattern : pattern.test(option.name),
    ),
  );
}
