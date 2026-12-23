import { expect, test } from 'claude-code/testing';
import { buildStubProcessRun } from './test-utils/build-stub-process-run.ts';
import { buildMockPermissionDecision } from './test-utils/factories/build-mock-permission-decision.ts';
import { buildMockProcessResult } from './test-utils/factories/build-mock-process-result.ts';

test('it logs the invocation and the fallback without copying child output', async ($, on) => {
  const decided = buildMockPermissionDecision({ decision: 'ask' });
  const logs: { readonly text: string; readonly to: string | undefined }[] = [];

  on('ui.log', (_api, event) => {
    logs.push({ text: event.text, to: event.to });

    return { value: undefined };
  });

  on('session.id', () => ({ value: 'session-1' }));
  on('session.cwd', () => ({ value: '/repo' }));
  on('tool.check', () => decided);

  on(
    'process.run',
    buildStubProcessRun({
      result: buildMockProcessResult({
        stdout: 'private-stdout-canary',
        stderr: 'private-stderr-canary',
      }),
    }).hook,
  );

  const result = await $.tool.check({ tool: 'Bash', input: { command: 'private-action-canary' } });

  expect(result).toStrictEqual(decided);

  expect(logs).toStrictEqual([
    { text: 'auto-mode action unavailable: evaluator invoked', to: 'debug' },
    {
      text: 'auto-mode action unavailable: manual approval retained; no usable verdict; inspect action diagnostics',
      to: 'debug',
    },
  ]);
});

test('it logs a subprocess failure when the child run fails', async ($, on) => {
  const decided = buildMockPermissionDecision({ decision: 'ask' });
  const logs: { readonly text: string; readonly to: string | undefined }[] = [];

  on('ui.log', (_api, event) => {
    logs.push({ text: event.text, to: event.to });

    return { value: undefined };
  });

  on('session.id', () => ({ value: 'session-1' }));
  on('session.cwd', () => ({ value: '/repo' }));
  on('tool.check', () => decided);
  on('process.run', buildStubProcessRun({ failure: 'synthetic child failure' }).hook);

  const result = await $.tool.check({ tool: 'Bash', input: {} });

  expect(result).toStrictEqual(decided);

  expect(logs).toStrictEqual([
    { text: 'auto-mode action unavailable: evaluator invoked', to: 'debug' },
    {
      text: 'auto-mode action unavailable: manual approval retained; subprocess failure',
      to: 'debug',
    },
  ]);
});

test('it names a call_ action ID in its log lines', async ($, on) => {
  const logs: { readonly text: string; readonly to: string | undefined }[] = [];

  on('ui.log', (_api, event) => {
    logs.push({ text: event.text, to: event.to });

    return { value: undefined };
  });

  on('session.id', () => ({ value: 'session-1' }));
  on('session.cwd', () => ({ value: '/repo' }));
  on('tool.check', () => buildMockPermissionDecision({ decision: 'ask' }));
  on('process.run', buildStubProcessRun({ result: buildMockProcessResult() }).hook);

  await $.tool.check({
    tool: 'Bash',
    input: { command: 'rm fixture.txt' },
    tool_use_id: 'call_0123456789abcdef01234567',
  });

  expect(logs).toStrictEqual([
    {
      text: 'auto-mode action call_0123456789abcdef01234567: evaluation skipped; untracked tool call',
      to: 'debug',
    },
  ]);
});

test('it shows the person a mistyped rules heading once, without child output', async ($, on) => {
  const decided = buildMockPermissionDecision({ decision: 'ask' });
  const shown: string[] = [];

  on('ui.log', (_api, event) => {
    if (event.to !== 'debug') {
      shown.push(event.text);
    }

    return { value: undefined };
  });

  on('session.id', () => ({ value: 'session-1' }));
  on('session.cwd', () => ({ value: '/repo' }));
  on('tool.check', () => decided);

  on(
    'process.run',
    buildStubProcessRun({
      result: buildMockProcessResult({
        stdout:
          '{"notice":"mistyped-rules-heading","path":"/policy/rules.md","line":4,"headings":["## HARD BLOCK rules"]}',
        stderr: 'private-stderr-canary',
      }),
    }).hook,
  );

  const first = await $.tool.check({ tool: 'Bash', input: { command: 'private-action-canary' } });
  const second = await $.tool.check({ tool: 'Bash', input: { command: 'private-action-canary' } });

  expect([first, second]).toStrictEqual([decided, decided]);

  expect(shown).toStrictEqual([
    'can\'t judge calls, so Claude Code asks you. Line 4 of /policy/rules.md has a mistyped heading. Write "## HARD BLOCK rules" there.',
  ]);
});
