import type { ModNotice, TierHeading } from '../../mods/auto-mode/contract/types.ts';

interface MistypedHeadingFacts {
  readonly path: string;
  readonly heading: { readonly line: number; readonly expected: readonly TierHeading[] };
}

export function renderNotice(mistyped: MistypedHeadingFacts): string {
  const notice: ModNotice = {
    notice: 'mistyped-rules-heading',
    path: mistyped.path,
    line: mistyped.heading.line,
    headings: mistyped.heading.expected,
  };

  return JSON.stringify(notice);
}
