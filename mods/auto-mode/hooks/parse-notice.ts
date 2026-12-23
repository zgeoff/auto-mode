import { TIER_HEADINGS } from '../contract/tier-headings.ts';
import type { ModNotice, TierHeading } from '../contract/types.ts';

// The person sees what this returns, so it takes only the one known notice, and
// no path that could break out of a line.
export function parseNotice(stdout: string): ModNotice | null {
  let body: unknown;

  try {
    body = JSON.parse(stdout);
  } catch {
    return null;
  }

  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return null;
  }

  if (
    Object.keys(body).toSorted().join(',') !== 'headings,line,notice,path' ||
    !('notice' in body && 'path' in body && 'line' in body && 'headings' in body) ||
    body.notice !== 'mistyped-rules-heading'
  ) {
    return null;
  }

  const path = body.path;
  const line = body.line;
  const headings = body.headings;

  if (
    typeof path !== 'string' ||
    path === '' ||
    /[\p{Cc}\p{Zl}\p{Zp}]/u.test(path) ||
    typeof line !== 'number' ||
    !Number.isSafeInteger(line) ||
    line < 1 ||
    !Array.isArray(headings) ||
    headings.length === 0
  ) {
    return null;
  }

  const known = headings.filter((heading) => isTierHeading(heading));

  return known.length === headings.length
    ? { notice: 'mistyped-rules-heading', path, line, headings: known }
    : null;
}

const KNOWN_HEADINGS: ReadonlySet<unknown> = new Set(Object.values(TIER_HEADINGS));

function isTierHeading(value: unknown): value is TierHeading {
  return KNOWN_HEADINGS.has(value);
}
