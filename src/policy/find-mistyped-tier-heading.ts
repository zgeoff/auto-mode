import { TIER_HEADINGS } from '../../mods/auto-mode/contract/tier-headings.ts';
import type { TierHeading } from '../../mods/auto-mode/contract/types.ts';

export interface MistypedHeading {
  readonly line: number;
  readonly written: string;

  // The headings that would keep the rules, any one of which may be the right one.
  readonly expected: readonly TierHeading[];
}

const HARD = TIER_HEADINGS.hard;
const SOFT = TIER_HEADINGS.soft;
const ALLOW = TIER_HEADINGS.allow;
const LINE_BREAK = /\r\n?|\n/u;

// A heading that leaves the rules under it out of both block tiers, which would
// drop them. The classifier reads a rule only from a `###` heading below one of
// the two tier headings, and the loader trims the text before it does.
export function findMistypedTierHeading(rules: string): MistypedHeading | null {
  const skipped = rules.length - rules.trimStart().length;
  const firstLine = rules.slice(0, skipped).split(LINE_BREAK).length;
  let section: { readonly line: number; readonly written: string } | null = null;
  let isRead = false;

  for (const [index, line] of rules.trim().split(LINE_BREAK).entries()) {
    const found = { line: firstLine + index, written: line.trim() };

    if (line.startsWith(HARD) || line.startsWith(SOFT)) {
      isRead = true;
      continue;
    }

    const tier = findMeantTier(line, isRead);

    if (tier !== null) {
      return { ...found, expected: [tier] };
    }

    if (line.startsWith('## ')) {
      section = found;
      isRead = /^## (?:allow[\s_-]+)?exceptions?\b/iu.test(line);
    } else if (line.startsWith('### ') && !isRead) {
      return { ...(section ?? found), expected: [HARD, SOFT, ALLOW] };
    }
  }

  return null;
}

const TIER_LINE = /^ {0,3}(?<marks>#{1,6})\s*(?<tier>hard|soft)(?![a-z])(?<rest>.*)$/iu;
const TIER_NAME = /^[\s_-]*(?:block(?:s|ing)?|deny|denies)[\s_-]+(?:rules?|entries)\s*:?\s*$/iu;
const SHORT_TIER_NAME = /^[\s_-]*(?:block(?:s|ing)?|deny|denies)\s*:?\s*$/iu;

// A rule inside a tier may be named `Soft Deny`, so there only the whole
// heading, with its last word, counts at another level than `##`.
function findMeantTier(line: string, isInTier: boolean): TierHeading | null {
  const groups = TIER_LINE.exec(line)?.groups;
  const rest = groups?.['rest'] ?? '';

  const isTier =
    groups?.['marks'] === '##' || TIER_NAME.test(rest) || (!isInTier && SHORT_TIER_NAME.test(rest));

  if (groups === undefined || !isTier) {
    return null;
  }

  return groups['tier']?.toLowerCase() === 'hard' ? HARD : SOFT;
}
