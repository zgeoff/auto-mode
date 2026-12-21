import type { HostEnvironment } from '../config/types.ts';

const GIT_OVERRIDES = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_COMMON_DIR'];

export function hasGitOverrides(env: HostEnvironment['env']): boolean {
  return GIT_OVERRIDES.some((name) => env[name] !== undefined);
}
