export interface MistypedHeading {
  readonly line: number;
  readonly written: string;
  readonly expected: string;
}

const TIER_HEADINGS = { hard: '## HARD BLOCK rules', soft: '## SOFT BLOCK rules' } as const;
const TIER_LINE = /^ {0,3}(?<marks>#{1,6})\s*(?<tier>hard|soft)\b(?<rest>.*)$/iu;

const TIER_NAME =
  /^[\s_-]*(?:block(?:s|ing)?|deny|denies)(?:[\s_-]+(?:rules?|entries))?\s*:?\s*$/iu;

// A heading that means a tier but isn't the one the classifier reads, which
// would drop every rule under it. A rule's own `###` name can start with the
// same word, so only a whole tier name counts at another level than `##`.
export function findMistypedTierHeading(rules: string): MistypedHeading | null {
  for (const [index, line] of rules.split(/\r?\n/u).entries()) {
    const groups = TIER_LINE.exec(line)?.groups;

    if (groups !== undefined) {
      const expected =
        groups['tier']?.toLowerCase() === 'hard' ? TIER_HEADINGS.hard : TIER_HEADINGS.soft;

      const isTier = groups['marks'] === '##' || TIER_NAME.test(groups['rest'] ?? '');

      if (isTier && !line.startsWith(expected)) {
        return { line: index + 1, written: line.trim(), expected };
      }
    }
  }

  return null;
}
