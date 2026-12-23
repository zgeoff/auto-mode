import type { ModNotice } from '../contract/types.ts';

export function formatNotice(notice: Readonly<ModNotice>): string {
  const headings = notice.headings.map((heading) => `"${heading}"`).join(' or ');

  return `can't judge calls, so Claude Code asks you. Line ${String(notice.line)} of ${notice.path} has a mistyped heading. Write ${headings} there.`;
}
