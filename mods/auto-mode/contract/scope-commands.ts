export const SCOPE_COMMANDS = {
  git: ['worktree add', 'checkout', 'switch', 'branch'],
  gh: ['pr create'],
  wt: ['switch'],
} as const;
