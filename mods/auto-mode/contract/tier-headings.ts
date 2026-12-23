// The headings a rules file puts its rules under, as the classifier reads them.
export const TIER_HEADINGS = {
  hard: '## HARD BLOCK rules',
  soft: '## SOFT BLOCK rules',
  allow: '## ALLOW exceptions',
} as const;
