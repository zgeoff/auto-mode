import { findCurrentDirectUserMessage } from '../../mods/auto-mode/contract/find-current-direct-user-message.ts';
import type { Config } from '../config/config.ts';
import { DEFAULT_BLOCK_THRESHOLD, resolveApiKey } from '../config/config.ts';
import { createDeadlineSignal } from '../config/create-deadline-signal.ts';
import { loadClaudeSettings } from '../config/load-claude-settings.ts';
import { pickClassifierLane } from '../config/pick-classifier-lane.ts';
import { buildRepositoryEvidence } from '../git/build-repository-evidence.ts';
import { loadCheckoutFacts } from '../git/load-checkout-facts.ts';
import { loadMCPServers } from '../git/load-mcp-servers.ts';
import { nodeHookFactsFiles } from '../git/node-hook-facts-files.ts';
import { readHookFacts } from '../git/read-hook-facts.ts';
import { loadPolicy } from '../policy/load-policy.ts';
import type { ActionRequest } from '../request/types.ts';
import { buildDecisionRequest } from './build-decision-request.ts';
import { buildJevOutcome } from './build-jev-outcome.ts';
import { buildSizedDecisionInput } from './build-sized-decision-input.ts';
import { collectConfigFilePaths } from './collect-config-file-paths.ts';
import { readLocalHookConfig } from './read-local-hook-config.ts';
import { sendDecision } from './send-decision.ts';
import type { DecisionDiagnostics, ModelOptions, ModelOutcome } from './types.ts';

export async function classifyWithJev(
  payload: ActionRequest,
  config: Config,
  options: Readonly<ModelOptions>,
): Promise<ModelOutcome> {
  const start = performance.now();
  const runtime = options.runtime;
  const host = runtime.host;
  let key: string | null = null;
  let stage: DecisionDiagnostics['stage'] = 'credential';
  const blockThreshold = config.blockThreshold ?? DEFAULT_BLOCK_THRESHOLD;
  let keySource: DecisionDiagnostics['keySource'] = 'none';

  const envKey =
    config.provider.apiKeyEnv === undefined ? undefined : host.env[config.provider.apiKeyEnv];

  if (envKey !== undefined && envKey !== '') {
    keySource = 'environment';
  } else if (config.provider.apiKeyCommand !== undefined && config.provider.apiKeyCommand !== '') {
    keySource = 'command';
  }

  try {
    const lane = pickClassifierLane(config.provider);

    if (lane.kind === 'refused') {
      throw new Error(`${lane.protocol} kinds only judge`);
    }

    key = await resolveApiKey(config.provider, options);

    if (key === null) {
      throw new Error('no API key: set the configured environment variable or key command');
    }

    stage = 'evidence';

    const directUserText = findCurrentDirectUserMessage(
      payload.decisionContext?.lastDirectUserMessage,
    );

    const settings = await (options.claudeSettings ??
      loadClaudeSettings(config.claudeSettingsPath, host));

    const checkout = await (options.checkout ??
      loadCheckoutFacts(payload.cwd, host.env, {
        readCheckout: options.readCheckout,
      }).catch(() => null));

    const repositoryContext =
      checkout === null ? null : buildRepositoryEvidence(checkout, options.taskScope);

    const command = payload.toolName === 'Bash' ? payload.toolInput['command'] : undefined;
    const configFiles = typeof command === 'string' ? collectConfigFilePaths(command) : [];

    const [policy, mcpServers, localHookConfig, hookFacts] = await Promise.all([
      loadPolicy(
        { classifierPath: config.classifierPath, rulesPath: config.rulesPath },
        'decision.md',
      ),
      loadMCPServers(payload.cwd, host, settings.userSettings, checkout ?? undefined).catch(
        () => [],
      ),
      readLocalHookConfig(payload),
      checkout === null || checkout.checkout === null
        ? null
        : readHookFacts(checkout.checkout, host, nodeHookFactsFiles, configFiles).catch(() => null),
    ]);

    const rulesSource = config.rulesPath === undefined ? 'shipped' : 'replacement';

    const request = buildDecisionRequest(payload, policy, {
      configuredRules: settings.rules,
      lastUserMessage: directUserText,
      rulesSource,
      repositoryContext,
      mcpServers,
      localHookConfig,
      hookFacts,
      exemptRules: options.exemptRules,
      writtenFiles: options.writtenFiles,
    });

    const signal = createDeadlineSignal(config.provider.timeoutMs, options);

    if (signal === null) {
      throw new DOMException('Evaluation deadline expired', 'AbortError');
    }

    stage = 'request';

    const result = await sendDecision(config.provider, key, request, {
      signal,
      fetch: runtime.fetch,
    });

    stage = 'response';

    options.onTaskContext?.(
      buildSizedDecisionInput(config.provider.model, request).input.state.taskContext,
    );

    return buildJevOutcome(
      { kind: 'reply', request, result, repositoryContext, writtenFiles: options.writtenFiles },
      { key, keySource, elapsedMs: performance.now() - start, blockThreshold },
      config,
    );
  } catch (error) {
    return buildJevOutcome(
      {
        kind: 'failure',
        error,
        stage,
        cancelled: options.signal?.aborted === true,
        deadlineExpired: options.deadlineAt !== undefined && runtime.now() >= options.deadlineAt,
      },
      { key, keySource, elapsedMs: performance.now() - start, blockThreshold },
      config,
    );
  }
}
