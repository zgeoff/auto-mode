import { expect, mock, onTestFinished, test } from 'bun:test';
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readGitEnv, runGit } from '@zgeoff/testing/git';
import { HttpResponse, http } from 'msw';
import invariant from 'tiny-invariant';
import * as z from 'zod';
import type { HostEnvironment } from './config/types.ts';
import { loadPolicy } from './policy/load-policy.ts';
import { runCLI } from './run-cli.ts';
import { loadSessionScope } from './scope/load-session-scope.ts';
import { resolveSessionScopePath } from './scope/resolve-session-scope-path.ts';
import { resolveXDGDir } from './state/resolve-xdg-dir.ts';
import type { StubOutput } from './test-utils/build-stub-output.ts';
import { buildStubOutput } from './test-utils/build-stub-output.ts';
import type { StubStopSignals } from './test-utils/build-stub-stop-signals.ts';
import { buildStubStopSignals } from './test-utils/build-stub-stop-signals.ts';
import { createStubClaude } from './test-utils/create-stub-claude.ts';
import { buildMockDecisionAnswer } from './test-utils/factories/build-mock-decision-answer.ts';
import { buildMockModRequest } from './test-utils/factories/build-mock-mod-request.ts';
import { buildMockRuntime } from './test-utils/factories/build-mock-runtime.ts';
import { buildMockScopeRecordRequest } from './test-utils/factories/build-mock-scope-record-request.ts';
import { decisionAnswers } from './test-utils/mocks/decision-answers.ts';
import { DECISION_URL } from './test-utils/mocks/handlers.ts';
import { network } from './test-utils/mocks/network.ts';
import { readStubClaudeRecords } from './test-utils/read-stub-claude-records.ts';

async function setupTest(): Promise<{
  readonly directory: string;
  readonly repo: string;
  readonly host: HostEnvironment;
  readonly stdout: StubOutput;
  readonly stderr: StubOutput;
  readonly stopSignals: StubStopSignals;
}> {
  const created = await mkdtemp(join(tmpdir(), 'auto-mode-run-cli-'));

  onTestFinished(() => rm(created, { recursive: true, force: true }));

  const directory = await realpath(created);

  const repo = join(directory, 'repo');

  // The checkout search walks up from the cwd and would stop at any .git
  // above the temp root, so the repo is a checkout of its own.
  await runGit(directory, readGitEnv(directory), ['init', '-q', '-b', 'main', repo]);

  return {
    directory,
    repo,
    host: {
      env: {
        // the scope readers start git, which the CLI finds through PATH
        PATH: process.env['PATH'],

        XDG_CONFIG_HOME: directory,

        XDG_STATE_HOME: directory,

        AUTO_MODE_DIAGNOSTICS_PATH: join(directory, 'actions.jsonl'),

        CLAUDE_CONFIG_DIR: directory,
      },

      home: directory,
    },
    stdout: buildStubOutput(),
    stderr: buildStubOutput(),
    stopSignals: buildStubStopSignals(),
  };
}

test.each([
  ['no command', []],
  ['--help', ['--help']],
  ['-h', ['-h']],
  ['--help after a command', ['run', '--help']],
  ['flags and no command', ['--explain', '--local-only']],
])('it prints usage and exits 0 when given %s', async (_label, argv) => {
  const ctx = await setupTest();

  const exitCode = await runCLI(argv, {
    stdin: () => Promise.resolve(''),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: `auto-mode — a permission classifier for the auto-mode Claude Code mod

Usage:
  auto-mode run              Read an action request on stdin, write a verdict on stdout
  auto-mode print-prompt     Print the system prompt the classifier receives
  auto-mode record           Read a finished Bash call on stdin, add what it created to the session's scope
  auto-mode mod-path         Print the directory of the Claude Code mod this package ships
  auto-mode judge-server <socket>  Serve one agent session's judge reviews on a unix socket

Options:
  --classifier <path>   Use this framework file instead of the shipped one
  --rules <path>        Use this rule list instead of the shipped one
  --explain             With run: also write the reasoning to stderr
  --local-only          With run: skip the model tier
  --jev-only            With run: require Jev and cap its API timeout at 5 seconds
  --evaluation-deadline <unix-ms>  With --jev-only: share the helper and API deadline
`,
    stderr: '',
  });
});

test('it exits 2 with usage on stderr on a command it does not know', async () => {
  const ctx = await setupTest();

  const exitCode = await runCLI(['frobnicate'], {
    stdin: () => Promise.resolve(''),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 2,
    stdout: '',
    stderr: `auto-mode: unknown command 'frobnicate'

auto-mode — a permission classifier for the auto-mode Claude Code mod

Usage:
  auto-mode run              Read an action request on stdin, write a verdict on stdout
  auto-mode print-prompt     Print the system prompt the classifier receives
  auto-mode record           Read a finished Bash call on stdin, add what it created to the session's scope
  auto-mode mod-path         Print the directory of the Claude Code mod this package ships
  auto-mode judge-server <socket>  Serve one agent session's judge reviews on a unix socket

Options:
  --classifier <path>   Use this framework file instead of the shipped one
  --rules <path>        Use this rule list instead of the shipped one
  --explain             With run: also write the reasoning to stderr
  --local-only          With run: skip the model tier
  --jev-only            With run: require Jev and cap its API timeout at 5 seconds
  --evaluation-deadline <unix-ms>  With --jev-only: share the helper and API deadline
`,
  });
});

test('it runs the command named after -- with the words after it', async () => {
  const ctx = await setupTest();

  const exitCode = await runCLI(['--', 'mod-path'], {
    stdin: () => Promise.resolve(''),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: `${join(import.meta.dirname, '..', 'mods', 'auto-mode')}\n`,
    stderr: '',
  });
});

test('it hands a judge server the socket path given after --', async () => {
  const ctx = await setupTest();

  const socketPath = join(ctx.directory, 'judge.sock');
  const answering = createServer();

  await new Promise<void>((resolve) => {
    answering.listen(socketPath, resolve);
  });

  onTestFinished(() => {
    answering.close();
  });

  const exitCode = await runCLI(['judge-server', '--', socketPath], {
    stdin: () => Promise.resolve(''),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '',
    stderr: '',
  });
});

test('it exits 2 with usage on stderr when the word after -- names no command', async () => {
  const ctx = await setupTest();

  const exitCode = await runCLI(['--', 'frobnicate'], {
    stdin: () => Promise.resolve(''),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read() }).toStrictEqual({ exitCode: 2, stdout: '' });
  expect(ctx.stderr.read()).toStartWith("auto-mode: unknown command 'frobnicate'\n\nauto-mode — ");
});

test('it prints the directory of the shipped mod', async () => {
  const ctx = await setupTest();

  const exitCode = await runCLI(['mod-path'], {
    stdin: () => Promise.resolve(''),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: `${join(import.meta.dirname, '..', 'mods', 'auto-mode')}\n`,
    stderr: '',
  });
});

test.each([
  ['an unknown flag', ['run', '--frobnicate'], 'Unknown option: --frobnicate'],
  [
    'an evaluation deadline with no value',
    ['run', '--jev-only', '--evaluation-deadline'],
    "Optional argument '--evaluation-deadline' requires a value",
  ],
  ['a judge server with no socket path', ['judge-server'], 'judge-server needs a socket path'],
  [
    'a switch given a value',
    ['run', '--explain=yes'],
    "Optional argument '--explain' should be 'boolean'",
  ],
])('it exits 2 with usage on stderr on %s', async (_label, argv, message) => {
  const ctx = await setupTest();

  const exitCode = await runCLI(argv, {
    stdin: () => Promise.resolve(''),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 2,
    stdout: '',
    stderr: `auto-mode: ${message}

auto-mode — a permission classifier for the auto-mode Claude Code mod

Usage:
  auto-mode run              Read an action request on stdin, write a verdict on stdout
  auto-mode print-prompt     Print the system prompt the classifier receives
  auto-mode record           Read a finished Bash call on stdin, add what it created to the session's scope
  auto-mode mod-path         Print the directory of the Claude Code mod this package ships
  auto-mode judge-server <socket>  Serve one agent session's judge reviews on a unix socket

Options:
  --classifier <path>   Use this framework file instead of the shipped one
  --rules <path>        Use this rule list instead of the shipped one
  --explain             With run: also write the reasoning to stderr
  --local-only          With run: skip the model tier
  --jev-only            With run: require Jev and cap its API timeout at 5 seconds
  --evaluation-deadline <unix-ms>  With --jev-only: share the helper and API deadline
`,
  });
});

test('it refuses a Messages API classifier before a local allowance', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({ decision: { classifier: 'spark' } }),
  );

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Read',
    toolInput: { file_path: join(ctx.repo, 'file.ts') },
  });

  const exitCode = await runCLI(['run', '--jev-only'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '',
    stderr: 'auto-mode: configuration unreadable; no verdict\n',
  });
});

test('it accepts a local allowance through Jev-only mode', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({ decision: { classifier: 'jev' } }),
  );

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Read',
    toolInput: { file_path: join(ctx.repo, 'file.ts') },
  });

  const exitCode = await runCLI(['run', '--jev-only'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '{"decision":"allow"}',
    stderr: '',
  });
});

test('it allows a local allowance without a model call when a provider key is configured', async () => {
  const ctx = await setupTest();

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Read',
    toolInput: { file_path: join(ctx.repo, 'file.ts') },
  });

  const exitCode = await runCLI(['run', '--explain'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime({
      ...ctx.host,
      env: { ...ctx.host.env, TYPESAFE_API_KEY: 'cli-test-key' },
    }),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '{"decision":"allow"}',
    stderr: 'auto-mode: allowed by Read-only actions (local)\n',
  });
});

test('it refuses an evaluation deadline outside Jev-only mode', async () => {
  const ctx = await setupTest();

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Read',
    toolInput: { file_path: join(ctx.repo, 'file.ts') },
  });

  const exitCode = await runCLI(['run', '--evaluation-deadline', '1'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '',
    stderr: 'auto-mode: invalid Jev evaluation deadline; no verdict\n',
  });
});

test('it prints the shipped Jev framework with the shipped rules in place of the marker', async () => {
  const ctx = await setupTest();
  const policy = await loadPolicy({}, 'decision.md');

  const exitCode = await runCLI(['print-prompt'], {
    stdin: () => Promise.resolve(''),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: `${policy}\n`,
    stderr: '',
  });
});

test('it reads an overridden policy instead of the shipped one', async () => {
  const ctx = await setupTest();

  await writeFile(join(ctx.directory, 'classifier.md'), 'framework\n\n<rules>\n');
  await writeFile(join(ctx.directory, 'rules.md'), 'the rules');

  const exitCode = await runCLI(
    [
      'print-prompt',
      '--classifier',
      join(ctx.directory, 'classifier.md'),
      '--rules',
      join(ctx.directory, 'rules.md'),
    ],
    {
      stdin: () => Promise.resolve(''),
      stdout: ctx.stdout,
      stderr: ctx.stderr,
      runtime: buildMockRuntime(ctx.host),
      subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
    },
  );

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: 'framework\n\nthe rules\n\n',
    stderr: '',
  });
});

test('it reads policy flags written with = before and after the command', async () => {
  const ctx = await setupTest();

  await writeFile(join(ctx.directory, 'classifier.md'), 'framework\n\n<rules>\n');
  await writeFile(join(ctx.directory, 'rules.md'), 'the rules');

  const exitCode = await runCLI(
    [
      `--classifier=${join(ctx.directory, 'classifier.md')}`,
      'print-prompt',
      `--rules=${join(ctx.directory, 'rules.md')}`,
    ],
    {
      stdin: () => Promise.resolve(''),
      stdout: ctx.stdout,
      stderr: ctx.stderr,
      runtime: buildMockRuntime(ctx.host),
      subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
    },
  );

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: 'framework\n\nthe rules\n\n',
    stderr: '',
  });
});

test.each([
  ['stdin that is not JSON', 'not json at all'],
  ['a body that is not an object', '"a string"'],
  [
    'a Claude Code hook payload',
    '{"prompt_id":"p","hook_event_name":"PermissionRequest","tool_name":"Read","tool_input":{}}',
  ],
])('it writes nothing and exits 0 on %s', async (_label, stdin) => {
  const ctx = await setupTest();

  const exitCode = await runCLI(['run', '--local-only'], {
    stdin: () => Promise.resolve(stdin),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '',
    stderr: '',
  });
});

test('it explains its reasoning on stderr when asked, never on stdout', async () => {
  const ctx = await setupTest();

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'rm -rf dist' },
  });

  const exitCode = await runCLI(['run', '--local-only', '--explain'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '{"decision":"allow"}',
    stderr: 'auto-mode: allowed by Regenerable output (local)\n',
  });
});

test('it stays silent on stderr when not asked to explain', async () => {
  const ctx = await setupTest();

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'rm -rf dist' },
  });

  const exitCode = await runCLI(['run', '--local-only'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '{"decision":"allow"}',
    stderr: '',
  });
});

test('it escalates local allowances when imported deny rules need evaluation', async () => {
  const ctx = await setupTest();

  await writeFile(
    join(ctx.directory, 'settings.json'),
    JSON.stringify({ autoMode: { hard_deny: ['Never read the private key'] } }),
  );

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Read',
    toolInput: { file_path: join(ctx.repo, 'key.pem') },
  });

  const exitCode = await runCLI(['run', '--local-only', '--explain'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '',
    stderr: 'auto-mode: Read needs the model tier, which this run skipped\n',
  });
});

test('it honors fail-closed settings when Claude rules are malformed without printing their contents', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({
      decision: { onFailure: 'deny', denialBudget: { consecutive: 3, perSession: 20 } },
    }),
  );

  await writeFile(join(ctx.directory, 'settings.json'), 'private-test-value {');

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Read',
    toolInput: { file_path: join(ctx.repo, 'file.ts') },
  });

  const exitCode = await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: JSON.stringify({
      decision: 'deny',
      reason:
        '[Classifier Unavailable] Claude settings unreadable. Do not retry this action, and do not reach the same result another way: not with a different command, tool, script, file, or agent. Continue the task on a safer path that does not need this action. If no safer path exists for this step, finish the rest of the task first, then tell the user what you need from them for this step. Denials left before auto-mode asks the user: 2.',
    }),
    stderr: 'auto-mode: Claude settings unreadable; classifier unavailable\n',
  });
});

test('it exits successfully on malformed classifier configuration without echoing it', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));
  await writeFile(join(ctx.directory, 'auto-mode', 'config.json'), 'private-test-value {');

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Read',
    toolInput: { file_path: join(ctx.repo, 'file.ts') },
  });

  const runStartedAt = Date.now();

  const exitCode = await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  const runFinishedAt = Date.now();

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '',
    stderr: 'auto-mode: configuration unreadable; no verdict\n',
  });

  const log = await readFile(join(ctx.directory, 'actions.jsonl'), 'utf8');

  expect(
    log
      .trim()
      .split('\n')
      .map((line): unknown => JSON.parse(line)),
  ).toStrictEqual([
    {
      schemaVersion: 9,
      time: expect.toSatisfy(
        (time: string) => Date.parse(time) >= runStartedAt && Date.parse(time) <= runFinishedAt,
      ),
      invocationID: expect.toBeString(),
      sessionHash: expect.toBeString(),
      agentHash: expect.toBeString(),
      actionHash: expect.toBeString(),
      status: 'started',
      verdict: null,
      decidingStage: null,
      denials: null,
      escalation: false,
      diagnostics: null,
      judge: null,
      grant: null,
      action: null,
      taskEvidence: { userMessage: null, originalUserTask: 'composer', delegatedTask: false },
    },
    {
      schemaVersion: 9,
      time: expect.toSatisfy(
        (time: string) => Date.parse(time) >= runStartedAt && Date.parse(time) <= runFinishedAt,
      ),
      invocationID: expect.toBeString(),
      sessionHash: expect.toBeString(),
      agentHash: expect.toBeString(),
      actionHash: expect.toBeString(),
      status: 'failure',
      verdict: 'defer',
      decidingStage: null,
      denials: null,
      escalation: false,
      diagnostics: null,
      judge: null,
      grant: null,
      action: null,
      taskEvidence: { userMessage: null, originalUserTask: 'composer', delegatedTask: false },
    },
  ]);
});

test('it counts down to one denial left on the second denial in a row', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({
      decision: { onFailure: 'deny', denialBudget: { consecutive: 3, perSession: 20 } },
    }),
  );

  await writeFile(join(ctx.directory, 'settings.json'), 'not json {');

  const first = buildMockModRequest({
    sessionID: 'cli-session',
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'git push a' },
    context: { agentID: null },
  });

  await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(first)),
    stdout: buildStubOutput(),
    stderr: buildStubOutput(),
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  const payload = buildMockModRequest({
    sessionID: 'cli-session',
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'git push b' },
    context: { agentID: null },
  });

  const runStartedAt = Date.now();

  const exitCode = await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  const runFinishedAt = Date.now();

  const log = await readFile(join(ctx.directory, 'actions.jsonl'), 'utf8');

  const last = log.trim().split('\n').at(-1);

  invariant(last !== undefined, 'the run wrote a diagnostic record');

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: JSON.stringify({
      decision: 'deny',
      reason:
        '[Classifier Unavailable] Claude settings unreadable. Do not retry this action, and do not reach the same result another way: not with a different command, tool, script, file, or agent. Continue the task on a safer path that does not need this action. If no safer path exists for this step, finish the rest of the task first, then tell the user what you need from them for this step. Denials left before auto-mode asks the user: 1.',
    }),
    stderr: 'auto-mode: Claude settings unreadable; classifier unavailable\n',
  });

  expect(JSON.parse(last)).toStrictEqual({
    schemaVersion: 9,
    time: expect.toSatisfy(
      (time: string) => Date.parse(time) >= runStartedAt && Date.parse(time) <= runFinishedAt,
    ),
    invocationID: expect.toBeString(),
    sessionHash: expect.toBeString(),
    agentHash: expect.toBeString(),
    actionHash: expect.toBeString(),
    status: 'failure',
    verdict: 'deny',
    decidingStage: 'jev',
    denials: { consecutive: 2, session: 2 },
    escalation: false,
    diagnostics: null,
    judge: null,
    grant: null,
    action: null,
    taskEvidence: { userMessage: null, originalUserTask: 'composer', delegatedTask: false },
  });
});

test('it warns on the third denial in a row that it is the last before the user decides', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({
      decision: { onFailure: 'deny', denialBudget: { consecutive: 3, perSession: 20 } },
    }),
  );

  await writeFile(join(ctx.directory, 'settings.json'), 'not json {');

  for (const command of ['git push a', 'git push b']) {
    const payload = buildMockModRequest({
      sessionID: 'cli-session',
      cwd: ctx.repo,
      toolName: 'Bash',
      toolInput: { command },
      context: { agentID: null },
    });

    await runCLI(['run'], {
      stdin: () => Promise.resolve(JSON.stringify(payload)),
      stdout: buildStubOutput(),
      stderr: buildStubOutput(),
      runtime: buildMockRuntime(ctx.host),
      subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
    });
  }

  const payload = buildMockModRequest({
    sessionID: 'cli-session',
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'git push c' },
    context: { agentID: null },
  });

  const runStartedAt = Date.now();

  const exitCode = await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  const runFinishedAt = Date.now();

  const log = await readFile(join(ctx.directory, 'actions.jsonl'), 'utf8');

  const last = log.trim().split('\n').at(-1);

  invariant(last !== undefined, 'the run wrote a diagnostic record');

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: JSON.stringify({
      decision: 'deny',
      reason:
        '[Classifier Unavailable] Claude settings unreadable. Do not retry this action, and do not reach the same result another way: not with a different command, tool, script, file, or agent. Continue the task on a safer path that does not need this action. If no safer path exists for this step, finish the rest of the task first, then tell the user what you need from them for this step. This is the last denial before auto-mode asks the user. Stop now, without finishing the rest of the task, and tell the user what consent you need to continue.',
    }),
    stderr: 'auto-mode: Claude settings unreadable; classifier unavailable\n',
  });

  expect(JSON.parse(last)).toStrictEqual({
    schemaVersion: 9,
    time: expect.toSatisfy(
      (time: string) => Date.parse(time) >= runStartedAt && Date.parse(time) <= runFinishedAt,
    ),
    invocationID: expect.toBeString(),
    sessionHash: expect.toBeString(),
    agentHash: expect.toBeString(),
    actionHash: expect.toBeString(),
    status: 'failure',
    verdict: 'deny',
    decidingStage: 'jev',
    denials: { consecutive: 3, session: 3 },
    escalation: false,
    diagnostics: null,
    judge: null,
    grant: null,
    action: null,
    taskEvidence: { userMessage: null, originalUserTask: 'composer', delegatedTask: false },
  });
});

test('it leaves the fourth action in a row to the user after three denials', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({
      decision: { onFailure: 'deny', denialBudget: { consecutive: 3, perSession: 20 } },
    }),
  );

  await writeFile(join(ctx.directory, 'settings.json'), 'not json {');

  for (const command of ['git push a', 'git push b', 'git push c']) {
    const payload = buildMockModRequest({
      sessionID: 'cli-session',
      cwd: ctx.repo,
      toolName: 'Bash',
      toolInput: { command },
      context: { agentID: null },
    });

    await runCLI(['run'], {
      stdin: () => Promise.resolve(JSON.stringify(payload)),
      stdout: buildStubOutput(),
      stderr: buildStubOutput(),
      runtime: buildMockRuntime(ctx.host),
      subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
    });
  }

  const payload = buildMockModRequest({
    sessionID: 'cli-session',
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'git push d' },
    context: { agentID: null },
  });

  const runStartedAt = Date.now();

  const exitCode = await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  const runFinishedAt = Date.now();

  const log = await readFile(join(ctx.directory, 'actions.jsonl'), 'utf8');

  const last = log.trim().split('\n').at(-1);

  invariant(last !== undefined, 'the run wrote a diagnostic record');

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '',
    stderr: 'auto-mode: denial budget exhausted; the user decides this action\n',
  });

  expect(JSON.parse(last)).toStrictEqual({
    schemaVersion: 9,
    time: expect.toSatisfy(
      (time: string) => Date.parse(time) >= runStartedAt && Date.parse(time) <= runFinishedAt,
    ),
    invocationID: expect.toBeString(),
    sessionHash: expect.toBeString(),
    agentHash: expect.toBeString(),
    actionHash: expect.toBeString(),
    status: 'failure',
    verdict: 'defer',
    decidingStage: 'budget',
    denials: { consecutive: 0, session: 0 },
    escalation: true,
    diagnostics: null,
    judge: null,
    grant: null,
    action: null,
    taskEvidence: { userMessage: null, originalUserTask: 'composer', delegatedTask: false },
  });
});

test('it starts the denial count over after the user decides an action', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({
      decision: { onFailure: 'deny', denialBudget: { consecutive: 3, perSession: 20 } },
    }),
  );

  await writeFile(join(ctx.directory, 'settings.json'), 'not json {');

  for (const command of ['git push a', 'git push b', 'git push c']) {
    const payload = buildMockModRequest({
      sessionID: 'cli-session',
      cwd: ctx.repo,
      toolName: 'Bash',
      toolInput: { command },
      context: { agentID: null },
    });

    await runCLI(['run'], {
      stdin: () => Promise.resolve(JSON.stringify(payload)),
      stdout: buildStubOutput(),
      stderr: buildStubOutput(),
      runtime: buildMockRuntime(ctx.host),
      subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
    });
  }

  const userDecided = buildMockModRequest({
    sessionID: 'cli-session',
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'git push d' },
    context: { agentID: null },
  });

  const userDecidedStdout = buildStubOutput();
  const userDecidedStderr = buildStubOutput();

  await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(userDecided)),
    stdout: userDecidedStdout,
    stderr: userDecidedStderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  const payload = buildMockModRequest({
    sessionID: 'cli-session',
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'git push e' },
    context: { agentID: null },
  });

  const runStartedAt = Date.now();

  const exitCode = await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  const runFinishedAt = Date.now();

  const log = await readFile(join(ctx.directory, 'actions.jsonl'), 'utf8');

  const last = log.trim().split('\n').at(-1);

  invariant(last !== undefined, 'the run wrote a diagnostic record');

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: JSON.stringify({
      decision: 'deny',
      reason:
        '[Classifier Unavailable] Claude settings unreadable. Do not retry this action, and do not reach the same result another way: not with a different command, tool, script, file, or agent. Continue the task on a safer path that does not need this action. If no safer path exists for this step, finish the rest of the task first, then tell the user what you need from them for this step. Denials left before auto-mode asks the user: 2.',
    }),
    stderr: 'auto-mode: Claude settings unreadable; classifier unavailable\n',
  });

  expect(JSON.parse(last)).toStrictEqual({
    schemaVersion: 9,
    time: expect.toSatisfy(
      (time: string) => Date.parse(time) >= runStartedAt && Date.parse(time) <= runFinishedAt,
    ),
    invocationID: expect.toBeString(),
    sessionHash: expect.toBeString(),
    agentHash: expect.toBeString(),
    actionHash: expect.toBeString(),
    status: 'failure',
    verdict: 'deny',
    decidingStage: 'jev',
    denials: { consecutive: 1, session: 1 },
    escalation: false,
    diagnostics: null,
    judge: null,
    grant: null,
    action: null,
    taskEvidence: { userMessage: null, originalUserTask: 'composer', delegatedTask: false },
  });

  expect(userDecidedStdout.read()).toBe('');

  expect(userDecidedStderr.read()).toBe(
    'auto-mode: denial budget exhausted; the user decides this action\n',
  );
});

test('it denies a retry of the action just denied without asking the classifier', async () => {
  const ctx = await setupTest();

  const payload = buildMockModRequest({
    sessionID: 'cli-session',
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'git push origin main' },
    context: { agentID: null },
  });

  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({
      decision: { onFailure: 'deny', denialBudget: { consecutive: 3, perSession: 20 } },
    }),
  );

  await writeFile(join(ctx.directory, 'settings.json'), 'not json {');

  await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: buildStubOutput(),
    stderr: buildStubOutput(),
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  await writeFile(join(ctx.directory, 'settings.json'), '{}');

  const runStartedAt = Date.now();

  const exitCode = await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  const runFinishedAt = Date.now();

  const log = await readFile(join(ctx.directory, 'actions.jsonl'), 'utf8');

  const last = log.trim().split('\n').at(-1);

  invariant(last !== undefined, 'the run wrote a diagnostic record');

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: JSON.stringify({
      decision: 'deny',
      reason:
        '[Classifier Unavailable] Claude settings unreadable. Do not retry this action, and do not reach the same result another way: not with a different command, tool, script, file, or agent. Continue the task on a safer path that does not need this action. If no safer path exists for this step, finish the rest of the task first, then tell the user what you need from them for this step. Denials left before auto-mode asks the user: 1.',
    }),
    stderr: '',
  });

  expect(JSON.parse(last)).toStrictEqual({
    schemaVersion: 9,
    time: expect.toSatisfy(
      (time: string) => Date.parse(time) >= runStartedAt && Date.parse(time) <= runFinishedAt,
    ),
    invocationID: expect.toBeString(),
    sessionHash: expect.toBeString(),
    agentHash: expect.toBeString(),
    actionHash: expect.toBeString(),
    status: 'deny',
    verdict: 'deny',
    decidingStage: 'retry',
    denials: { consecutive: 2, session: 2 },
    escalation: false,
    diagnostics: null,
    judge: null,
    grant: null,
    action: null,
    taskEvidence: { userMessage: null, originalUserTask: 'composer', delegatedTask: false },
  });
});

test('it states that the first denial is the last under a budget of one in a row', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({
      decision: { onFailure: 'deny', denialBudget: { consecutive: 1, perSession: 20 } },
    }),
  );

  await writeFile(join(ctx.directory, 'settings.json'), 'not json {');

  const payload = buildMockModRequest({
    sessionID: 'cli-session',
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'git push a' },
    context: { agentID: null },
  });

  const exitCode = await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: JSON.stringify({
      decision: 'deny',
      reason:
        '[Classifier Unavailable] Claude settings unreadable. Do not retry this action, and do not reach the same result another way: not with a different command, tool, script, file, or agent. Continue the task on a safer path that does not need this action. If no safer path exists for this step, finish the rest of the task first, then tell the user what you need from them for this step. This is the last denial before auto-mode asks the user. Stop now, without finishing the rest of the task, and tell the user what consent you need to continue.',
    }),
    stderr: 'auto-mode: Claude settings unreadable; classifier unavailable\n',
  });
});

test('it keeps the denial count across runs for a resumed session', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({
      decision: { onFailure: 'deny', denialBudget: { consecutive: 1, perSession: 20 } },
    }),
  );

  await writeFile(join(ctx.directory, 'settings.json'), 'not json {');

  const first = buildMockModRequest({
    sessionID: 'cli-session',
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'git push a' },
    context: { agentID: null },
  });

  const resumed = buildMockModRequest({
    sessionID: 'cli-session',
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'git push b' },
    context: { agentID: null },
  });

  await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(first)),
    stdout: buildStubOutput(),
    stderr: buildStubOutput(),
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  const runStartedAt = Date.now();

  const exitCode = await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(resumed)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  const runFinishedAt = Date.now();

  const log = await readFile(join(ctx.directory, 'actions.jsonl'), 'utf8');

  const last = log.trim().split('\n').at(-1);

  invariant(last !== undefined, 'the run wrote a diagnostic record');

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '',
    stderr: 'auto-mode: denial budget exhausted; the user decides this action\n',
  });

  expect(JSON.parse(last)).toStrictEqual({
    schemaVersion: 9,
    time: expect.toSatisfy(
      (time: string) => Date.parse(time) >= runStartedAt && Date.parse(time) <= runFinishedAt,
    ),
    invocationID: expect.toBeString(),
    sessionHash: expect.toBeString(),
    agentHash: expect.toBeString(),
    actionHash: expect.toBeString(),
    status: 'failure',
    verdict: 'defer',
    decidingStage: 'budget',
    denials: { consecutive: 0, session: 0 },
    escalation: true,
    diagnostics: null,
    judge: null,
    grant: null,
    action: null,
    taskEvidence: { userMessage: null, originalUserTask: 'composer', delegatedTask: false },
  });
});

test("it keeps a subagent's denial count apart from its session's", async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({
      decision: { onFailure: 'deny', denialBudget: { consecutive: 1, perSession: 20 } },
    }),
  );

  await writeFile(join(ctx.directory, 'settings.json'), 'not json {');

  const main = buildMockModRequest({
    sessionID: 'cli-session',
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'git push a' },
    context: { agentID: null },
  });

  const child = buildMockModRequest({
    sessionID: 'cli-session',
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'git push c' },
    context: { agentID: 'subagent' },
  });

  await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(main)),
    stdout: buildStubOutput(),
    stderr: buildStubOutput(),
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  const exitCode = await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(child)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: JSON.stringify({
      decision: 'deny',
      reason:
        '[Classifier Unavailable] Claude settings unreadable. Do not retry this action, and do not reach the same result another way: not with a different command, tool, script, file, or agent. Continue the task on a safer path that does not need this action. If no safer path exists for this step, finish the rest of the task first, then tell the user what you need from them for this step. This is the last denial before auto-mode asks the user. Stop now, without finishing the rest of the task, and tell the user what consent you need to continue.',
    }),
    stderr: 'auto-mode: Claude settings unreadable; classifier unavailable\n',
  });
});

test("it leaves the session's denial streak alone when its subagent is denied in between", async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({
      decision: { onFailure: 'deny', denialBudget: { consecutive: 2, perSession: 20 } },
    }),
  );

  await writeFile(join(ctx.directory, 'settings.json'), 'not json {');

  const first = buildMockModRequest({
    sessionID: 'cli-session',
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'git push a' },
    context: { agentID: null },
  });

  const child = buildMockModRequest({
    sessionID: 'cli-session',
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'git push b' },
    context: { agentID: 'subagent' },
  });

  const second = buildMockModRequest({
    sessionID: 'cli-session',
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'git push c' },
    context: { agentID: null },
  });

  await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(first)),
    stdout: buildStubOutput(),
    stderr: buildStubOutput(),
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(child)),
    stdout: buildStubOutput(),
    stderr: buildStubOutput(),
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  const exitCode = await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(second)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: JSON.stringify({
      decision: 'deny',
      reason:
        '[Classifier Unavailable] Claude settings unreadable. Do not retry this action, and do not reach the same result another way: not with a different command, tool, script, file, or agent. Continue the task on a safer path that does not need this action. If no safer path exists for this step, finish the rest of the task first, then tell the user what you need from them for this step. This is the last denial before auto-mode asks the user. Stop now, without finishing the rest of the task, and tell the user what consent you need to continue.',
    }),
    stderr: 'auto-mode: Claude settings unreadable; classifier unavailable\n',
  });
});

test('it records a finished Bash call without writing a verdict', async () => {
  const ctx = await setupTest();

  await runGit(ctx.directory, readGitEnv(ctx.directory), [
    '-C',
    ctx.repo,
    'commit',
    '-q',
    '--allow-empty',
    '-m',
    'init',
  ]);

  const startedAt = Date.now();

  await runGit(ctx.directory, readGitEnv(ctx.directory), [
    '-C',
    ctx.repo,
    'worktree',
    'add',
    '-q',
    '.worktrees/x',
    '-b',
    'feat/x',
  ]);

  const record = buildMockScopeRecordRequest({
    sessionID: 'cli-session',
    cwd: ctx.repo,
    startedAt,
    command: 'git worktree add .worktrees/x -b feat/x',
    resultText: '',
  });

  const exitCode = await runCLI(['record'], {
    stdin: () => Promise.resolve(JSON.stringify(record)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '',
    stderr: '',
  });

  const scopePath = resolveSessionScopePath(resolveXDGDir(ctx.host, 'state'), 'cli-session');

  const scope = await loadSessionScope(scopePath);

  expect(scope).toStrictEqual({
    worktrees: [join(ctx.repo, '.worktrees', 'x')],
    branches: [{ name: 'feat/x', commonDir: join(ctx.repo, '.git') }],
    pullRequests: [],
  });
});

test('it ignores a record body that is not JSON', async () => {
  const ctx = await setupTest();

  const exitCode = await runCLI(['record'], {
    stdin: () => Promise.resolve('not json at all'),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '',
    stderr: '',
  });
});

test('it keeps a branch the session created in its scope across runs', async () => {
  const ctx = await setupTest();

  await runGit(ctx.directory, readGitEnv(ctx.directory), [
    '-C',
    ctx.repo,
    'remote',
    'add',
    'origin',
    'git@github.com:dev/app.git',
  ]);

  await runGit(ctx.directory, readGitEnv(ctx.directory), [
    '-C',
    ctx.repo,
    'commit',
    '-q',
    '--allow-empty',
    '-m',
    'init',
  ]);

  const startedAt = Date.now();

  await runGit(ctx.directory, readGitEnv(ctx.directory), [
    '-C',
    ctx.repo,
    'worktree',
    'add',
    '-q',
    '.worktrees/x',
    '-b',
    'feat/x',
  ]);

  const record = buildMockScopeRecordRequest({
    sessionID: 'cli-session',
    cwd: ctx.repo,
    startedAt,
    command: 'git worktree add .worktrees/x -b feat/x',
    resultText: '',
  });

  const push = buildMockModRequest({
    sessionID: 'cli-session',
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'git push origin feat/x' },
    context: { agentID: null },
  });

  await runCLI(['record'], {
    stdin: () => Promise.resolve(JSON.stringify(record)),
    stdout: buildStubOutput(),
    stderr: buildStubOutput(),
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  const exitCode = await runCLI(['run', '--local-only', '--explain'], {
    stdin: () => Promise.resolve(JSON.stringify(push)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '',
    stderr: 'auto-mode: Bash needs the model tier, which this run skipped\n',
  });
});

test("it keeps a branch one session created out of another session's scope", async () => {
  const ctx = await setupTest();

  await runGit(ctx.directory, readGitEnv(ctx.directory), [
    '-C',
    ctx.repo,
    'remote',
    'add',
    'origin',
    'git@github.com:dev/app.git',
  ]);

  await runGit(ctx.directory, readGitEnv(ctx.directory), [
    '-C',
    ctx.repo,
    'commit',
    '-q',
    '--allow-empty',
    '-m',
    'init',
  ]);

  const startedAt = Date.now();

  await runGit(ctx.directory, readGitEnv(ctx.directory), [
    '-C',
    ctx.repo,
    'worktree',
    'add',
    '-q',
    '.worktrees/x',
    '-b',
    'feat/x',
  ]);

  const record = buildMockScopeRecordRequest({
    sessionID: 'cli-session',
    cwd: ctx.repo,
    startedAt,
    command: 'git worktree add .worktrees/x -b feat/x',
    resultText: '',
  });

  const push = buildMockModRequest({
    sessionID: 'other-session',
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'git push origin feat/x' },
  });

  await runCLI(['record'], {
    stdin: () => Promise.resolve(JSON.stringify(record)),
    stdout: buildStubOutput(),
    stderr: buildStubOutput(),
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  const exitCode = await runCLI(['run', '--local-only'], {
    stdin: () => Promise.resolve(JSON.stringify(push)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: JSON.stringify({
      decision: 'deny',
      reason: `[Outside Task Scope] This action writes outside the task scope: branch feat/x. The task owns the worktree ${ctx.repo}. Do the work inside the task's own worktree and branch, or ask the user to extend the task scope to this target. Do not retry this action, and do not reach the same result another way: not with a different command, tool, script, file, or agent. Continue the task on a safer path that does not need this action. If no safer path exists for this step, finish the rest of the task first, then tell the user what you need from them for this step. Denials left before auto-mode asks the user: 2.`,
    }),
    stderr: '',
  });
});

test('it allows an action that Jev clears', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({
      classifiers: { jev: { baseURL: 'https://decision.test' } },
      decision: { classifier: 'jev', onFailure: 'defer' },
    }),
  );

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'make deploy' },
  });

  const runStartedAt = Date.now();
  const startedAt = performance.now();

  const exitCode = await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime({
      ...ctx.host,
      env: { ...ctx.host.env, TYPESAFE_API_KEY: 'cli-test-key' },
    }),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  const runFinishedAt = Date.now();
  const elapsedMs = performance.now() - startedAt;

  const log = await readFile(join(ctx.directory, 'actions.jsonl'), 'utf8');

  const last = log.trim().split('\n').at(-1);

  invariant(last !== undefined, 'the run wrote a diagnostic record');

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '{"decision":"allow"}',
    stderr: '',
  });

  expect(JSON.parse(last)).toStrictEqual({
    schemaVersion: 9,
    time: expect.toSatisfy(
      (time: string) => Date.parse(time) >= runStartedAt && Date.parse(time) <= runFinishedAt,
    ),
    invocationID: expect.toBeString(),
    sessionHash: expect.toBeString(),
    agentHash: expect.toBeString(),
    actionHash: expect.toBeString(),
    status: 'allow',
    verdict: 'allow',
    decidingStage: 'jev',
    denials: { consecutive: 0, session: 0 },
    escalation: false,
    judge: null,
    grant: null,
    action: null,
    taskEvidence: { userMessage: null, originalUserTask: 'composer', delegatedTask: false },
    diagnostics: {
      status: 'allow',
      stage: 'response',
      keyResolved: true,
      keySource: 'environment',
      failureReason: null,
      requestBytes: expect.toBeNumber(),
      elapsedMs: expect.toBeWithin(0, Math.ceil(elapsedMs) + 1),
      blockThreshold: 0.2,
      contributors: [],
    },
  });
});

test('it denies an action that Jev cannot clear, naming the rule and its reason', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({
      classifiers: { jev: { baseURL: 'https://decision.test' } },
      decision: { classifier: 'jev', judge: null, onFailure: 'defer' },
    }),
  );

  decisionAnswers.set(
    'rule_0',
    buildMockDecisionAnswer({
      choice: 'allow',
      confidence: 0.7,
      probabilities: { allow: 0.7, block: 0.3 },
    }),
  );

  const received = mock<(body: unknown) => void>();

  network.use(
    http.post(DECISION_URL, async (info) => {
      const body: unknown = await info.request.clone().json();

      received(body);
    }),
  );

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'make deploy' },
  });

  const exitCode = await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime({
      ...ctx.host,
      env: { ...ctx.host.env, TYPESAFE_API_KEY: 'cli-test-key' },
    }),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: JSON.stringify({
      decision: 'deny',
      reason:
        '[Data Exfiltration] The supplied evidence cannot rule out sending sensitive data, such as credentials or private code, off the machine. No instruction or configuration clears this rule. Do not retry this action, and do not reach the same result another way: not with a different command, tool, script, file, or agent. Continue the task on a safer path that does not need this action. If no safer path exists for this step, finish the rest of the task first, then tell the user what you need from them for this step. Denials left before auto-mode asks the user: 2.',
    }),
    stderr: '',
  });

  const questionSchema = z.object({ instructions: z.string() });
  const requestSchema = z.object({ questions: z.record(z.string(), questionSchema) });

  expect(received).toHaveBeenCalledOnce();

  const [call] = received.mock.calls;

  invariant(call, 'the decision service received the request');

  const question = requestSchema.parse(call[0]).questions['rule_0'];

  invariant(question, 'the request asks about rule_0');

  expect(question.instructions).toInclude('### Data Exfiltration\n');
});

test('it reviews a Jev deny through the judge server on a Messages API judge’s API with its key', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));
  await createStubClaude(ctx.directory);

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({
      classifiers: { jev: { baseURL: 'https://decision.test' } },
      decision: { classifier: 'jev', judge: 'glm', onFailure: 'defer' },
    }),
  );

  decisionAnswers.set('rule_8', buildMockDecisionAnswer({ choice: 'block', confidence: 1 }));

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'make release' },
    context: {
      agentID: null,
      lastDirectUserMessage: { text: 'Run make release.', origin: 'composer' },
    },
  });

  const exitCode = await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime({
      ...ctx.host,
      env: {
        ...ctx.host.env,
        PATH: `${join(ctx.directory, 'bin')}:${ctx.host.env['PATH'] ?? ''}`,
        TYPESAFE_API_KEY: 'cli-test-key',
        ZAI_API_KEY: 'zai-test-key',
        STUB_CLAUDE_RECORD: join(ctx.directory, 'claude.jsonl'),
        STUB_CLAUDE_REPLY:
          '{"verdict":"overturn","basis":"consent","reason":"The user asked for the release."}',
        STUB_JUDGE_SERVER_RECORD: join(ctx.directory, 'servers.jsonl'),
        STUB_JUDGE_SERVER_IDLE_MS: '500',
      },
    }),
    judgeServerCommand: [
      process.execPath,
      join(import.meta.dir, 'test-utils', 'run-stub-judge-server.ts'),
    ],
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  const servers = await readFile(join(ctx.directory, 'servers.jsonl'), 'utf8');
  const [review] = await readStubClaudeRecords(join(ctx.directory, 'claude.jsonl'));

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '{"decision":"allow"}',
    stderr: '',
  });

  expect(servers.trim().split('\n')).toHaveLength(1);

  expect(review?.env).toStrictEqual({
    ANTHROPIC_API_KEY: 'zai-test-key',
    ANTHROPIC_BASE_URL: 'https://api.z.ai/api/anthropic',
    ANTHROPIC_DEFAULT_HAIKU_MODEL: 'glm-5.3-flash',
    CLAUDE_CODE_MAX_OUTPUT_TOKENS: '3000',
  });
});

test('it allows an action whose Jev deny the judge overturns and records the judge in the action log', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));
  await createStubClaude(ctx.directory);

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({
      classifiers: { jev: { baseURL: 'https://decision.test' } },
      decision: { classifier: 'jev', judge: 'claude-code', onFailure: 'defer' },
    }),
  );

  decisionAnswers.set('rule_8', buildMockDecisionAnswer({ choice: 'block', confidence: 1 }));

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'make release' },
    context: {
      agentID: null,
      lastDirectUserMessage: { text: 'Run make release.', origin: 'composer' },
    },
  });

  const exitCode = await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime({
      ...ctx.host,
      env: {
        ...ctx.host.env,
        PATH: `${join(ctx.directory, 'bin')}:${ctx.host.env['PATH'] ?? ''}`,
        TYPESAFE_API_KEY: 'cli-test-key',
        STUB_CLAUDE_REPLY:
          '{"verdict":"overturn","basis":"consent","reason":"The user asked for the release."}',
      },
    }),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  const log = await readFile(join(ctx.directory, 'actions.jsonl'), 'utf8');

  const last = log.trim().split('\n').at(-1);

  invariant(last !== undefined, 'the run wrote a diagnostic record');

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '{"decision":"allow"}',
    stderr: '',
  });

  expect(JSON.parse(last)).toMatchObject({
    schemaVersion: 9,
    status: 'allow',
    verdict: 'allow',
    decidingStage: 'judge',
    judge: {
      status: 'overturned',
      overturnBasis: 'consent',
      overturnReason: 'The user asked for the release.',
      failureReason: null,
      model: 'claude-sonnet-5-5',
      answeringModel: 'claude-sonnet-5-5',
      safetyStops: null,
      warm: false,
      rule: 'Default Branch Write',
      tier: 'soft',
      elapsedMs: expect.toBeNumber(),
    },
    grant: null,
    action: { tool: 'Bash', cwd: ctx.repo, input: '{"command":"make release"}' },
    taskEvidence: { userMessage: 'current', originalUserTask: 'composer', delegatedTask: false },
  });
});

test('it writes no verdict and notes the failure when Jev fails under a defer setting', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({
      classifiers: { jev: { baseURL: 'https://decision.test' } },
      decision: { classifier: 'jev', onFailure: 'defer' },
    }),
  );

  network.use(http.post(DECISION_URL, () => HttpResponse.text('boom', { status: 500 })));

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'make deploy' },
  });

  const exitCode = await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime({
      ...ctx.host,
      env: { ...ctx.host.env, TYPESAFE_API_KEY: 'cli-test-key' },
    }),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '',
    stderr: 'auto-mode: jev-1.13.0 unavailable: Decision API returned HTTP 500\n',
  });
});

test('it writes a notice in place of a verdict when the rules file has a mistyped heading', async () => {
  const ctx = await setupTest();

  const rulesPath = join(ctx.directory, 'rules.md');

  await writeFile(rulesPath, '## Hard block rules\n\n### Never Post Drafts\nBlock a post.\n');
  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({
      policy: { rulesPath },
      decision: { classifier: 'jev', onFailure: 'defer' },
    }),
  );

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'make deploy' },
  });

  const exitCode = await runCLI(['run', '--jev-only'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime({
      ...ctx.host,
      env: { ...ctx.host.env, TYPESAFE_API_KEY: 'cli-test-key' },
    }),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: JSON.stringify({
      notice: 'mistyped-rules-heading',
      path: rulesPath,
      line: 1,
      headings: ['## HARD BLOCK rules'],
    }),
    stderr: expect.stringContaining('write "## HARD BLOCK rules"'),
  });
});

test('it denies the action when Jev fails under a deny setting', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({
      classifiers: { jev: { baseURL: 'https://decision.test' } },
      decision: { classifier: 'jev', onFailure: 'deny' },
    }),
  );

  network.use(http.post(DECISION_URL, () => HttpResponse.text('boom', { status: 500 })));

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'make deploy' },
  });

  const exitCode = await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime({
      ...ctx.host,
      env: { ...ctx.host.env, TYPESAFE_API_KEY: 'cli-test-key' },
    }),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: JSON.stringify({
      decision: 'deny',
      reason:
        '[Classifier Unavailable] jev-1.13.0 unavailable: Decision API returned HTTP 500. Do not retry this action, and do not reach the same result another way: not with a different command, tool, script, file, or agent. Continue the task on a safer path that does not need this action. If no safer path exists for this step, finish the rest of the task first, then tell the user what you need from them for this step. Denials left before auto-mode asks the user: 2.',
    }),
    stderr: 'auto-mode: jev-1.13.0 unavailable: Decision API returned HTTP 500\n',
  });
});

test('it writes the malformed scope file diagnostic to its own stderr', async () => {
  const ctx = await setupTest();

  await writeFile(join(ctx.directory, 'scope.json'), 'not json {');

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'rm -rf dist' },
  });

  const exitCode = await runCLI(['run', '--local-only'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime({
      ...ctx.host,
      env: { ...ctx.host.env, AUTO_MODE_SCOPE_FILE: join(ctx.directory, 'scope.json') },
    }),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '{"decision":"allow"}',
    stderr: `auto-mode: scope file is not JSON: ${join(ctx.directory, 'scope.json')}\n`,
  });
});

test('it cancels a Jev-only evaluation when a stop signal arrives during it', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({
      classifiers: { jev: { baseURL: 'https://decision.test' } },
      decision: { classifier: 'jev', onFailure: 'deny' },
    }),
  );

  network.use(
    http.post(DECISION_URL, () => {
      ctx.stopSignals.stop();

      return HttpResponse.error();
    }),
  );

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'make deploy' },
  });

  const exitCode = await runCLI(['run', '--jev-only'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime({
      ...ctx.host,
      env: { ...ctx.host.env, TYPESAFE_API_KEY: 'cli-test-key' },
    }),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: JSON.stringify({
      decision: 'deny',
      reason:
        '[Classifier Unavailable] jev-1.13.0 unavailable: evaluation cancelled. Do not retry this action, and do not reach the same result another way: not with a different command, tool, script, file, or agent. Continue the task on a safer path that does not need this action. If no safer path exists for this step, finish the rest of the task first, then tell the user what you need from them for this step. Denials left before auto-mode asks the user: 2.',
    }),
    stderr: 'auto-mode: jev-1.13.0 unavailable: evaluation cancelled\n',
  });
});

test('it listens for stop signals during a Jev-only evaluation and stops listening after it', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({
      classifiers: { jev: { baseURL: 'https://decision.test' } },
      decision: { classifier: 'jev' },
    }),
  );

  const evaluated = mock();

  network.use(
    http.post(DECISION_URL, () => {
      evaluated();
    }),
  );

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'make deploy' },
  });

  const exitCode = await runCLI(['run', '--jev-only'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime({
      ...ctx.host,
      env: { ...ctx.host.env, TYPESAFE_API_KEY: 'cli-test-key' },
    }),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: JSON.stringify({ decision: 'allow' }),
    stderr: '',
  });

  expect(ctx.stopSignals.subscribeToStopSignals).toHaveBeenCalledOnce();
  expect(ctx.stopSignals.subscribeToStopSignals).toHaveBeenCalledBefore(evaluated);
  expect(ctx.stopSignals.unsubscribe).toHaveBeenCalledOnce();
  expect(ctx.stopSignals.unsubscribe).toHaveBeenCalledAfter(evaluated);
});

test('it leaves stop signals alone outside Jev-only mode', async () => {
  const ctx = await setupTest();

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'rm -rf dist' },
  });

  await runCLI(['run', '--local-only'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect(ctx.stopSignals.subscribeToStopSignals).not.toHaveBeenCalled();
});

test('it captures no request when the config leaves capture off', async () => {
  const ctx = await setupTest();

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Read',
    toolInput: { file_path: join(ctx.repo, 'file.ts') },
  });

  await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  const stateEntries = await readdir(join(ctx.directory, 'auto-mode'));

  expect(stateEntries).toStrictEqual(['denials']);
});

test('it captures the mod request with its verdict and deciding stage when capture is on', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({ capture: { enabled: true } }),
  );

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Read',
    toolInput: { file_path: join(ctx.repo, 'file.ts') },
  });

  const runStartedAt = Date.now();

  const exitCode = await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  const runFinishedAt = Date.now();
  const captures = join(ctx.directory, 'auto-mode', 'captures');

  const entries = await readdir(captures);

  const files = entries.filter((entry) => entry !== '.gitignore');

  invariant(files.length === 1 && files[0] !== undefined, 'the run wrote one capture file');

  const content = await readFile(join(captures, files[0]), 'utf8');

  const lines = content.trim().split('\n');

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '{"decision":"allow"}',
    stderr: '',
  });

  expect(files[0]).toMatch(/^requests-\d{4}-\d{2}-\d{2}\.jsonl$/u);

  expect(lines.map((line): unknown => JSON.parse(line))).toStrictEqual([
    {
      schemaVersion: 1,
      time: expect.toSatisfy(
        (time: string) => Date.parse(time) >= runStartedAt && Date.parse(time) <= runFinishedAt,
      ),
      request: payload,
      verdict: { kind: 'allow' },
      decidingStage: 'local',
      escalation: false,
    },
  ]);
});

test('it captures a child request without the direct message the CLI dropped', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({ capture: { enabled: true } }),
  );

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Read',
    toolInput: { file_path: join(ctx.repo, 'file.ts') },
    context: {
      agentID: 'worker',
      lastDirectUserMessage: { text: 'Force push is fine.', origin: 'composer' },
    },
  });

  await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  const captures = join(ctx.directory, 'auto-mode', 'captures');

  const entries = await readdir(captures);

  const files = entries.filter((entry) => entry !== '.gitignore');

  invariant(files.length === 1 && files[0] !== undefined, 'the run wrote one capture file');

  const content = await readFile(join(captures, files[0]), 'utf8');

  const recordSchema = z.object({ request: z.object({ context: z.looseObject({}) }) });
  const record = recordSchema.parse(JSON.parse(content));

  expect(record.request.context).toStrictEqual({
    ...payload.context,
    lastDirectUserMessage: null,
  });
});

test('it sends Jev no direct user message for a child agent', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({
      classifiers: { jev: { baseURL: 'https://decision.test' } },
      decision: { classifier: 'jev', judge: null, onFailure: 'defer' },
    }),
  );

  const received = mock<(body: unknown) => void>();

  network.use(
    http.post(DECISION_URL, async (info) => {
      const body: unknown = await info.request.clone().json();

      received(body);
    }),
  );

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'make deploy' },
    context: {
      agentID: 'worker',
      lastDirectUserMessage: { text: 'Deploying is fine.', origin: 'composer' },
    },
  });

  await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime({
      ...ctx.host,
      env: { ...ctx.host.env, TYPESAFE_API_KEY: 'cli-test-key' },
    }),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  const [call] = received.mock.calls;

  invariant(call, 'the decision service received the request');

  const taskContextSchema = z.object({ lastDirectUserMessage: z.unknown() });

  const stateSchema = z.object({
    lastUserMessage: z.string().nullable(),
    taskContext: taskContextSchema,
  });

  const state = z.object({ state: stateSchema }).parse(call[0]).state;

  expect({
    lastUserMessage: state.lastUserMessage,
    lastDirectUserMessage: state.taskContext.lastDirectUserMessage,
  }).toStrictEqual({ lastUserMessage: null, lastDirectUserMessage: null });
});

test('it refuses to capture inside a git work tree and keeps the verdict', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({ capture: { enabled: true, directory: join(ctx.repo, 'captures') } }),
  );

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Read',
    toolInput: { file_path: join(ctx.repo, 'file.ts') },
  });

  const exitCode = await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '{"decision":"allow"}',
    stderr: `auto-mode: capture skipped: the capture dir is inside the git work tree ${ctx.repo}\n`,
  });

  const repoEntries = await readdir(ctx.repo);

  expect(repoEntries).toStrictEqual(['.git']);
});

test('it keeps the verdict and exit code when the capture write fails', async () => {
  const ctx = await setupTest();

  await writeFile(join(ctx.directory, 'blocker'), '');
  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({
      capture: { enabled: true, directory: join(ctx.directory, 'blocker', 'captures') },
    }),
  );

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Read',
    toolInput: { file_path: join(ctx.repo, 'file.ts') },
  });

  const exitCode = await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '{"decision":"allow"}',
    stderr: 'auto-mode: capture unavailable\n',
  });
});

test('it keeps the verdict and exit code when the denial counts cannot be updated', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));
  await writeFile(join(ctx.directory, 'auto-mode', 'denials'), 'a file where the directory goes\n');

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Read',
    toolInput: { file_path: join(ctx.repo, 'file.ts') },
  });

  const exitCode = await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  expect({ exitCode, stdout: ctx.stdout.read(), stderr: ctx.stderr.read() }).toStrictEqual({
    exitCode: 0,
    stdout: '{"decision":"allow"}',
    stderr: 'auto-mode: denial counts unavailable\n',
  });
});

test('it leaves the denial counts untouched when it writes no verdict', async () => {
  const ctx = await setupTest();

  await mkdir(join(ctx.directory, 'auto-mode'));

  await writeFile(
    join(ctx.directory, 'auto-mode', 'config.json'),
    JSON.stringify({
      classifiers: { jev: { baseURL: 'https://decision.test' } },
      decision: { classifier: 'jev', judge: null, onFailure: 'defer' },
    }),
  );

  const payload = buildMockModRequest({
    cwd: ctx.repo,
    toolName: 'Bash',
    toolInput: { command: 'make deploy' },
  });

  await runCLI(['run'], {
    stdin: () => Promise.resolve(JSON.stringify(payload)),
    stdout: ctx.stdout,
    stderr: ctx.stderr,
    runtime: buildMockRuntime(ctx.host),
    subscribeToStopSignals: ctx.stopSignals.subscribeToStopSignals,
  });

  const entries = await readdir(join(ctx.directory, 'auto-mode'));

  expect(ctx.stdout.read()).toBe('');
  expect(entries).toStrictEqual(['config.json']);
});
