import { readdir, readlink } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import type { Config } from '../config/config.ts';
import { resolveConfigPath } from '../config/config.ts';
import { resolveClaudeConfigPath } from '../config/resolve-claude-config-path.ts';
import type { HostEnvironment } from '../config/types.ts';
import { nodeHookFactsFiles } from '../git/node-hook-facts-files.ts';
import { readHookFacts } from '../git/read-hook-facts.ts';
import type { Checkout, HookFactsFiles } from '../git/types.ts';
import { resolveShippedPolicyDir } from '../policy/resolve-shipped-policy-dir.ts';
import { resolveXDGDir } from '../state/resolve-xdg-dir.ts';
import type { ProtectedPath } from './classify-edit.ts';
import { resolveEditTarget } from './resolve-edit-target.ts';

export type PolicyPaths = Pick<Config, 'classifierPath' | 'claudeSettingsPath' | 'rulesPath'>;

// The files outside the fixed list that decide what auto-mode allows or what
// Git's hooks run, each as named and as its links resolve. It returns null when
// the hooks of the checkout can't be told.
export async function readProtectedPaths(
  checkout: Readonly<Checkout> | null,
  host: Readonly<HostEnvironment>,
  config: Readonly<PolicyPaths>,
): Promise<ProtectedPath[] | null> {
  const [own, hooks] = await Promise.all([
    resolveLinks(collectOwnPaths(host, config), 'auto-mode configuration or state'),
    checkout === null ? [] : readHookPaths(checkout, host),
  ]);

  return hooks === null ? null : [...own, ...hooks];
}

async function resolveLinks(paths: readonly string[], label: string): Promise<ProtectedPath[]> {
  const targets = await Promise.all(paths.map((path) => resolveLink(path)));

  return [...paths, ...targets.filter((path) => path !== null)].map((path) => ({ path, label }));
}

async function resolveLink(path: string): Promise<string | null> {
  const target = await resolveEditTarget(path);

  if (target !== null) {
    return target;
  }

  // Creating the missing file that a link names puts the link in force.
  const link = await readlink(path).catch(() => null);

  return link === null ? null : resolve(dirname(path), link);
}

// The loaders read a relative path from the folder this process runs in.
function collectOwnPaths(host: Readonly<HostEnvironment>, config: Readonly<PolicyPaths>): string[] {
  const configPath = resolveConfigPath(host);

  const named = [config.rulesPath, config.classifierPath, config.claudeSettingsPath]
    .filter((path) => typeof path === 'string')
    .map((path) => resolve(path));

  return [
    dirname(configPath),
    configPath,
    resolveXDGDir(host, 'state'),
    resolveClaudeConfigPath(host, 'settings.json'),
    resolveShippedPolicyDir(),
    ...named,
  ];
}

// Git reads settings from these over every config file.
const CONFIG_OVERRIDES = ['GIT_CONFIG_COUNT', 'GIT_CONFIG_PARAMETERS'];

// A `[hook "name"]` section registers a command that sits anywhere, and the
// reader of hook facts leaves `~user/` and `%(prefix)/` as they are.
const UNTELLABLE_HOOKS = /\[\s*hook\b|hookspath\s*=\s*"?(?:%\(|~[^/])/iu;

async function readHookPaths(
  checkout: Readonly<Checkout>,
  host: Readonly<HostEnvironment>,
): Promise<ProtectedPath[] | null> {
  const configPaths: string[] = [];
  let isUntellable = false;

  const files: HookFactsFiles = {
    readText: async (path, maxBytes) => {
      configPaths.push(path);

      const text = await nodeHookFactsFiles.readText(path, maxBytes);

      isUntellable ||= UNTELLABLE_HOOKS.test(text ?? '');

      return text;
    },

    // Only the probe for a worktree's own config bears on the hooks folder.
    probeFile: (path) =>
      path === join(checkout.gitDir, 'config.worktree')
        ? nodeHookFactsFiles.probeFile(path)
        : Promise.resolve(false),
  };

  const hooks = await readHookFacts(checkout, host, files, []);

  if (
    hooks === null ||
    isUntellable ||
    CONFIG_OVERRIDES.some((name) => host.env[name] !== undefined)
  ) {
    return null;
  }

  const names = await readdir(hooks.hooksDirectory).catch((error: unknown) => {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return [];
    }

    throw error;
  });

  const lefthookConfig = host.env['LEFTHOOK_CONFIG'] ?? '';
  const scripts = names.map((name) => join(hooks.hooksDirectory, name));

  const hookPaths = [
    hooks.hooksDirectory,
    ...scripts,
    ...(lefthookConfig === '' ? [] : [resolve(checkout.worktree, lefthookConfig)]),
  ];

  const [protectedHooks, protectedConfigs] = await Promise.all([
    resolveLinks(hookPaths, 'a hook file'),
    resolveLinks(configPaths, 'git configuration'),
  ]);

  return [...protectedHooks, ...protectedConfigs];
}
