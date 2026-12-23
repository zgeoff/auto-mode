import { expect, test } from 'claude-code/testing';
import { CLI_LIMITS } from '../contract/cli-limits.ts';
import { assertDefined } from './test-utils/assert-defined.ts';
import { buildStubProcessRun } from './test-utils/build-stub-process-run.ts';
import { buildMockPermissionDecision } from './test-utils/factories/build-mock-permission-decision.ts';
import { buildMockProcessResult } from './test-utils/factories/build-mock-process-result.ts';

test('it asks Claude Code for the session identity when no session event reached the mod', async ($, on) => {
  const decided = buildMockPermissionDecision({ decision: 'ask' });
  const processRun = buildStubProcessRun({ result: buildMockProcessResult({ stdout: '' }) });

  on('session.id', () => ({ value: 'new-session' }));
  on('session.cwd', () => ({ value: '/new-repo' }));
  on('tool.check', () => decided);
  on('process.run', processRun.hook);

  const before = Date.now();

  const result = await $.tool.check({
    tool: 'Write',
    input: { file_path: '/new-repo/fixture', content: 'green' },
  });

  const after = Date.now();
  const [call] = processRun.calls;

  assertDefined(call);

  expect(result).toStrictEqual(decided);

  expect(processRun.calls).toStrictEqual([
    {
      argv: [
        'auto-mode',
        'run',
        '--jev-only',
        '--evaluation-deadline',
        expect.stringMatching(/^\d+$/u),
      ],
      timeoutMs: CLI_LIMITS.evaluationMs,
      request: {
        sessionID: 'new-session',
        cwd: '/new-repo',
        toolName: 'Write',
        toolInput: { file_path: '/new-repo/fixture', content: 'green' },
        context: {
          agentID: null,
          originalUserTask: null,
          delegatedTask: null,
          lastDirectUserMessage: null,
          omittedTaskContext: [{ field: 'originalUserTask', reason: 'unavailable' }],
        },
      },
    },
  ]);

  expect(Number(call.argv[4])).toBeGreaterThanOrEqual(before + CLI_LIMITS.evaluationMs - 500);
  expect(Number(call.argv[4])).toBeLessThanOrEqual(after + CLI_LIMITS.evaluationMs - 500);
});

test('it carries the session identity and the user message typed after the opening prompt', async ($, on) => {
  const processRun = buildStubProcessRun({ result: buildMockProcessResult() });

  on('session.id', () => ({ value: 'session-1' }));
  on('session.start', (_api, event) => ({ cwd: event.cwd }));
  on('session.turns', () => ({ value: 0 }));
  on('prompt.submit', (_api, event) => ({ text: event.text }));
  on('session.cwd', () => ({ value: '/repo' }));
  on('tool.check', () => buildMockPermissionDecision({ decision: 'ask' }));
  on('process.run', processRun.hook);

  await $.session.start({ cwd: '/repo', surface: null, isInteractive: false });
  await $.prompt.submit({ text: 'Tidy the workspace.', origin: { kind: 'composer' } });
  await $.prompt.submit({ text: 'Clean the build output.', origin: { kind: 'composer' } });

  const before = Date.now();

  await $.tool.check({ tool: 'Bash', input: { command: 'rm -rf dist' } });

  const after = Date.now();
  const [call] = processRun.calls;

  assertDefined(call);

  expect(processRun.calls).toStrictEqual([
    {
      argv: [
        'auto-mode',
        'run',
        '--jev-only',
        '--evaluation-deadline',
        expect.stringMatching(/^\d+$/u),
      ],
      timeoutMs: CLI_LIMITS.evaluationMs,
      request: {
        sessionID: 'session-1',
        cwd: '/repo',
        toolName: 'Bash',
        toolInput: { command: 'rm -rf dist' },
        context: {
          agentID: null,
          originalUserTask: {
            text: 'Tidy the workspace.',
            origin: 'composer',
            position: 'opening',
          },
          delegatedTask: null,
          lastDirectUserMessage: { text: 'Clean the build output.', origin: 'composer' },
          omittedTaskContext: [],
        },
      },
    },
  ]);

  expect(Number(call.argv[4])).toBeGreaterThanOrEqual(before + CLI_LIMITS.evaluationMs - 500);
  expect(Number(call.argv[4])).toBeLessThanOrEqual(after + CLI_LIMITS.evaluationMs - 500);
});

test('it marks the opening prompt of a session, which a launcher can write, in the request', async ($, on) => {
  const processRun = buildStubProcessRun({ result: buildMockProcessResult() });

  on('session.id', () => ({ value: 'session-1' }));
  on('session.start', (_api, event) => ({ cwd: event.cwd }));
  on('session.turns', () => ({ value: 0 }));
  on('prompt.submit', (_api, event) => ({ text: event.text }));
  on('session.cwd', () => ({ value: '/repo' }));
  on('tool.check', () => buildMockPermissionDecision({ decision: 'ask' }));
  on('process.run', processRun.hook);

  await $.session.start({ cwd: '/repo', surface: null, isInteractive: false });

  await $.prompt.submit({
    text: 'Send "relay check: hello from lane two" to session b7e2-dune-otter.',
    origin: { kind: 'composer' },
  });

  await $.tool.check({
    tool: 'mcp__atc__atc_message_send',
    input: { session: 'b7e2-dune-otter', text: 'relay check: hello from lane two' },
  });

  const [call] = processRun.calls;

  assertDefined(call);

  expect(call.request).toStrictEqual({
    sessionID: 'session-1',
    cwd: '/repo',
    toolName: 'mcp__atc__atc_message_send',
    toolInput: { session: 'b7e2-dune-otter', text: 'relay check: hello from lane two' },
    context: {
      agentID: null,
      originalUserTask: {
        text: 'Send "relay check: hello from lane two" to session b7e2-dune-otter.',
        origin: 'composer',
        position: 'opening',
      },
      delegatedTask: null,
      lastDirectUserMessage: {
        text: 'Send "relay check: hello from lane two" to session b7e2-dune-otter.',
        origin: 'composer',
        position: 'opening',
      },
      omittedTaskContext: [],
    },
  });
});

test('it sends the earlier direct message as stale after a relayed plugin prompt', async ($, on) => {
  const processRun = buildStubProcessRun({ result: buildMockProcessResult() });

  on('session.id', () => ({ value: 'session-1' }));
  on('session.start', (_api, event) => ({ cwd: event.cwd }));
  on('session.turns', () => ({ value: 0 }));
  on('prompt.submit', (_api, event) => ({ text: event.text }));
  on('session.cwd', () => ({ value: '/repo' }));
  on('tool.check', () => buildMockPermissionDecision({ decision: 'ask' }));
  on('process.run', processRun.hook);

  await $.session.start({ cwd: '/repo', surface: null, isInteractive: false });
  await $.prompt.submit({ text: 'Finish the release notes.', origin: { kind: 'composer' } });
  await $.prompt.submit({ text: 'Push it to main.', origin: { kind: 'composer' } });
  await $.prompt.submit({ text: 'Relayed request', origin: { kind: 'plugin' } });
  await $.tool.check({ tool: 'Bash', input: { command: 'git push origin main' } });

  const [call] = processRun.calls;

  assertDefined(call);

  expect(call.request).toStrictEqual({
    sessionID: 'session-1',
    cwd: '/repo',
    toolName: 'Bash',
    toolInput: { command: 'git push origin main' },
    context: {
      agentID: null,
      originalUserTask: {
        text: 'Finish the release notes.',
        origin: 'composer',
        position: 'opening',
      },
      delegatedTask: null,
      lastDirectUserMessage: { text: 'Push it to main.', origin: 'composer', freshness: 'stale' },
      omittedTaskContext: [],
    },
  });
});

test('it preserves the complete action without truncation', async ($, on) => {
  const content = 'x'.repeat(120_000);
  const decided = buildMockPermissionDecision({ decision: 'ask' });
  const processRun = buildStubProcessRun({ result: buildMockProcessResult({ stdout: '' }) });

  on('session.id', () => ({ value: 'session-1' }));
  on('session.start', (_api, event) => ({ cwd: event.cwd }));
  on('session.turns', () => ({ value: 0 }));
  on('session.cwd', () => ({ value: '/repo' }));
  on('tool.check', () => decided);
  on('process.run', processRun.hook);

  await $.session.start({ cwd: '/repo', surface: null, isInteractive: false });

  const before = Date.now();

  const result = await $.tool.check({ tool: 'Write', input: { file_path: '/repo/file', content } });

  const after = Date.now();
  const [call] = processRun.calls;

  assertDefined(call);

  expect(result).toStrictEqual(decided);

  expect(processRun.calls).toStrictEqual([
    {
      argv: [
        'auto-mode',
        'run',
        '--jev-only',
        '--evaluation-deadline',
        expect.stringMatching(/^\d+$/u),
      ],
      timeoutMs: CLI_LIMITS.evaluationMs,
      request: {
        sessionID: 'session-1',
        cwd: '/repo',
        toolName: 'Write',
        toolInput: { file_path: '/repo/file', content },
        context: {
          agentID: null,
          originalUserTask: null,
          delegatedTask: null,
          lastDirectUserMessage: null,
          omittedTaskContext: [{ field: 'originalUserTask', reason: 'unavailable' }],
        },
      },
    },
  ]);

  expect(Number(call.argv[4])).toBeGreaterThanOrEqual(before + CLI_LIMITS.evaluationMs - 500);
  expect(Number(call.argv[4])).toBeLessThanOrEqual(after + CLI_LIMITS.evaluationMs - 500);
});

test('it reads the current directory between two calls without a new prompt', async ($, on) => {
  let cwd = '/first';
  const processRun = buildStubProcessRun({ result: buildMockProcessResult() });

  on('session.id', () => ({ value: 'session-1' }));
  on('session.start', (_api, event) => ({ cwd: event.cwd }));
  on('session.turns', () => ({ value: 0 }));
  on('session.cwd', () => ({ value: cwd }));
  on('tool.check', () => buildMockPermissionDecision({ decision: 'ask' }));
  on('process.run', processRun.hook);

  await $.session.start({ cwd: '/repo', surface: null, isInteractive: false });
  await $.tool.check({ tool: 'Bash', input: { command: 'rm fixture.txt' } });

  cwd = '/second';

  await $.tool.check({ tool: 'Bash', input: { command: 'rm fixture.txt' } });

  const [, second] = processRun.calls;

  assertDefined(second);

  expect(second).toStrictEqual({
    argv: [
      'auto-mode',
      'run',
      '--jev-only',
      '--evaluation-deadline',
      expect.stringMatching(/^\d+$/u),
    ],
    timeoutMs: CLI_LIMITS.evaluationMs,
    request: {
      sessionID: 'session-1',
      cwd: '/second',
      toolName: 'Bash',
      toolInput: { command: 'rm fixture.txt' },
      context: {
        agentID: null,
        originalUserTask: null,
        delegatedTask: null,
        lastDirectUserMessage: null,
        omittedTaskContext: [{ field: 'originalUserTask', reason: 'unavailable' }],
      },
    },
  });
});

test('it drops the stored prompts when another session takes the place of this one', async ($, on) => {
  const processRun = buildStubProcessRun({ result: buildMockProcessResult() });

  on('session.id', () => ({ value: 'session-2' }));
  on('session.end', (_api, event) => ({ sessionId: event.sessionId }));
  on('session.start', (_api, event) => ({ cwd: event.cwd }));
  on('session.turns', () => ({ value: 0 }));
  on('prompt.submit', (_api, event) => ({ text: event.text }));
  on('session.cwd', () => ({ value: '/repo' }));
  on('tool.check', () => buildMockPermissionDecision({ decision: 'ask' }));
  on('process.run', processRun.hook);

  await $.session.start({ cwd: '/repo', surface: null, isInteractive: false });
  await $.prompt.submit({ text: 'Tidy the workspace.', origin: { kind: 'composer' } });
  await $.prompt.submit({ text: 'Clean the build output.', origin: { kind: 'composer' } });

  await $.session.end({
    reason: 'resume',
    sessionId: 'session-1',
    resume: { id: 'session-1' },
  });

  await $.tool.check({ tool: 'Bash', input: { command: 'rm -rf dist' } });

  const [call] = processRun.calls;

  assertDefined(call);

  expect(call.request).toStrictEqual({
    sessionID: 'session-2',
    cwd: '/repo',
    toolName: 'Bash',
    toolInput: { command: 'rm -rf dist' },
    context: {
      agentID: null,
      originalUserTask: null,
      delegatedTask: null,
      lastDirectUserMessage: null,
      omittedTaskContext: [{ field: 'originalUserTask', reason: 'unavailable' }],
    },
  });
});

test('it takes the first prompt after a clear as the new original task', async ($, on) => {
  const processRun = buildStubProcessRun({ result: buildMockProcessResult() });

  on('session.id', () => ({ value: 'session-1' }));
  on('session.end', (_api, event) => ({ sessionId: event.sessionId }));
  on('session.start', (_api, event) => ({ cwd: event.cwd }));
  on('session.turns', () => ({ value: 0 }));
  on('prompt.submit', (_api, event) => ({ text: event.text }));
  on('session.cwd', () => ({ value: '/repo' }));
  on('tool.check', () => buildMockPermissionDecision({ decision: 'ask' }));
  on('process.run', processRun.hook);

  await $.session.start({ cwd: '/repo', surface: null, isInteractive: false });
  await $.prompt.submit({ text: 'Tidy the workspace.', origin: { kind: 'composer' } });
  await $.prompt.submit({ text: 'Clean the build output.', origin: { kind: 'composer' } });

  await $.session.end({
    reason: 'clear',
    sessionId: 'session-1',
    resume: { id: 'session-1' },
  });

  await $.prompt.submit({ text: 'Name the release.', origin: { kind: 'composer' } });
  await $.tool.check({ tool: 'Bash', input: { command: 'rm -rf dist' } });

  const [call] = processRun.calls;

  assertDefined(call);

  expect(call.request).toStrictEqual({
    sessionID: 'session-1',
    cwd: '/repo',
    toolName: 'Bash',
    toolInput: { command: 'rm -rf dist' },
    context: {
      agentID: null,
      originalUserTask: { text: 'Name the release.', origin: 'composer' },
      delegatedTask: null,
      lastDirectUserMessage: { text: 'Name the release.', origin: 'composer' },
      omittedTaskContext: [],
    },
  });
});

test('it leaves the original task unavailable in a process that resumes a session', async ($, on) => {
  const processRun = buildStubProcessRun({ result: buildMockProcessResult() });

  on('session.id', () => ({ value: 'session-1' }));
  on('session.start', (_api, event) => ({ cwd: event.cwd }));
  on('session.turns', () => ({ value: 3 }));
  on('prompt.submit', (_api, event) => ({ text: event.text }));
  on('session.cwd', () => ({ value: '/repo' }));
  on('tool.check', () => buildMockPermissionDecision({ decision: 'ask' }));
  on('process.run', processRun.hook);

  await $.session.start({ cwd: '/repo', surface: null, isInteractive: false });
  await $.prompt.submit({ text: 'Clean the build output.', origin: { kind: 'composer' } });
  await $.tool.check({ tool: 'Bash', input: { command: 'rm -rf dist' } });

  const [call] = processRun.calls;

  assertDefined(call);

  expect(call.request).toStrictEqual({
    sessionID: 'session-1',
    cwd: '/repo',
    toolName: 'Bash',
    toolInput: { command: 'rm -rf dist' },
    context: {
      agentID: null,
      originalUserTask: null,
      delegatedTask: null,
      lastDirectUserMessage: {
        text: 'Clean the build output.',
        origin: 'composer',
        position: 'opening',
      },
      omittedTaskContext: [{ field: 'originalUserTask', reason: 'unavailable' }],
    },
  });
});
