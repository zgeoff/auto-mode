import type { DirectUserMessage, UserTask } from '../contract/types.ts';

export interface PermissionDecision {
  readonly decision: 'allow' | 'ask' | 'deny';
  readonly reason?: string;
  readonly rule?: string;
  readonly hook?: string;
}

export interface ProcessInput {
  readonly argv: readonly string[];
  readonly init?: { readonly stdin?: string; readonly timeoutMs?: number };
}

export interface ProcessResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
  readonly isStdoutTruncated: boolean;
  readonly isStderrTruncated: boolean;
}

interface CheckInput {
  readonly tool: string;
  readonly input: unknown;
  readonly tool_use_id?: string;
}

interface CallInput {
  readonly tool: string;
  readonly tool_use_id?: string;
  readonly agentId?: string;
  readonly command?: unknown;
}

export interface CallResult {
  readonly result?: unknown;
  readonly deny?: string;
  readonly text?: string;
  readonly isError?: true;
}

export interface PromptContext {
  readonly originalUserTask: UserTask | null;
  readonly lastDirectUserMessage: DirectUserMessage | null;
  readonly canCaptureOriginal: boolean;
  readonly awaitsOpeningPrompt: boolean;
}

interface PromptInput {
  readonly text: string;
  readonly origin: { readonly kind: string };
}

interface SpawnInput {
  readonly prompt: string;
  readonly cwd?: string;
  readonly parentAgentId?: string;
}

interface SessionStartInput {
  readonly cwd: string;
  readonly surface: string | null;
  readonly isInteractive: boolean;
}

interface SessionEndInput {
  readonly reason: string;
  readonly sessionId: string;
  readonly resume: { readonly id: string };
}

interface ModEvents {
  readonly 'session.start': {
    readonly input: SessionStartInput;
    readonly result: { readonly cwd: string };
  };
  readonly 'session.end': {
    readonly input: SessionEndInput;
    readonly result: { readonly sessionId: string };
  };
  readonly 'prompt.submit': { readonly input: PromptInput; readonly result: object };
  readonly 'agent.spawn': {
    readonly input: SpawnInput;
    readonly result: { readonly agentId?: string; readonly model?: string; readonly deny?: string };
  };
  readonly 'tool.call': { readonly input: CallInput; readonly result: CallResult };
  readonly 'tool.check': { readonly input: CheckInput; readonly result: PermissionDecision };
  readonly 'process.run': {
    readonly input: ProcessInput;
    readonly result: { readonly value: ProcessResult };
  };
  readonly 'session.cwd': { readonly input: object; readonly result: { readonly value: string } };
  readonly 'session.id': { readonly input: object; readonly result: { readonly value: string } };
  readonly 'session.turns': { readonly input: object; readonly result: { readonly value: number } };
  readonly 'ui.log': {
    readonly input: { readonly text: string; readonly to?: 'debug' | 'transcript' };
    readonly result: object;
  };
}

interface Next<E extends keyof ModEvents> {
  (input: ModEvents[E]['input']): Promise<ModEvents[E]['result']>;
  readonly signal: Pick<AbortSignal, 'aborted'>;
  readonly budget: { readonly remainingMs: number };
}

// The host's default is the transcript, in a line that Claude never reads.
interface LogOptions {
  readonly to?: 'debug' | 'transcript';
}

// The call a mod makes differs from the event a hook receives: the host adds the
// parent agent to the event, and the call takes the spawn options.
interface AgentSpawnArgs {
  readonly prompt: string;
  readonly description?: string;
  readonly subagentType?: string;
  readonly model?: string;
  readonly name?: string;
  readonly cwd?: string;
}

export interface ModAPI {
  readonly ui: { readonly log: (text: string, options?: LogOptions) => void };
  readonly session: {
    readonly cwd: () => Promise<string>;
    readonly id: () => Promise<string>;
    readonly turns: () => Promise<number>;
    readonly start: (input: SessionStartInput) => Promise<object>;
    readonly end: (input: SessionEndInput) => Promise<object>;
  };
  readonly process: {
    readonly run: (argv: readonly string[], init?: ProcessInput['init']) => Promise<ProcessResult>;
  };
  readonly prompt: { readonly submit: (input: PromptInput) => Promise<object> };
  readonly agent: {
    readonly spawn: (input: AgentSpawnArgs) => Promise<ModEvents['agent.spawn']['result']>;
  };
  readonly tool: {
    readonly check: (input: CheckInput) => Promise<PermissionDecision>;
    readonly call: (input: CallInput) => Promise<CallResult>;
  };
}

export type ModOn = <E extends keyof ModEvents>(
  event: E,
  hook: (
    api: ModAPI,
    input: ModEvents[E]['input'],
    next: Next<E>,
  ) => ModEvents[E]['result'] | Promise<ModEvents[E]['result']>,
) => void;

export interface ModOptions {
  readonly command?: unknown;
}
