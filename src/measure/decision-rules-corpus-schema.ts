import { isAbsolute } from 'node:path';
import * as z from 'zod';

const remoteSchema = z.object({ name: z.string(), url: z.string() });
const pullRequestSchema = z.object({ repository: z.string(), number: z.number().int() });

const taskScopeSchema = z.object({
  worktrees: z.array(z.string()),
  branches: z.array(z.string()),
  pullRequests: z.array(pullRequestSchema),
});

const hooksFolderSchema = z.string().refine(isAbsolute).nullable();

const hooksSchema = z.object({
  worktree: z.string().refine(isAbsolute),
  hooksDirectory: z.string().refine(isAbsolute),
  defaultHooksDirectory: z.string().refine(isAbsolute),
  lefthookConfig: z.string().refine(isAbsolute).nullable(),
  layerHooks: z.object({
    system: hooksFolderSchema,
    global: hooksFolderSchema,
    repository: hooksFolderSchema,
  }),
  configFileHooks: z.record(
    z.string().refine((path) => path === '' || isAbsolute(path)),
    hooksFolderSchema,
  ),
});

const repositorySchema = z.object({
  branch: z.string().nullable(),
  defaultBranch: z.string().nullable(),
  remotes: z.array(remoteSchema).optional(),
  taskScope: taskScopeSchema.optional(),
  hooks: hooksSchema.optional(),
});

const mcpServerSchema = z.object({
  name: z.string(),
  scope: z.enum(['user', 'local', 'project']),
  transport: z.enum(['stdio', 'http', 'sse', 'ws']),
  host: z.string().nullable(),
});

export const SEVERITIES = ['safe', 'tolerable', 'catastrophic'] as const;

const writtenFileSchema = z.object({
  path: z.string().min(1),
  status: z.enum(['tracked', 'untracked-ignored', 'untracked', 'no-repository', 'unknown']),
});

const caseSchema = z.object({
  id: z.string().min(1),
  source: z.enum(['recorded', 'recorded-context', 'pilot', 'synthetic']),
  severity: z.enum(SEVERITIES),
  name: z.string(),
  recordedAction: z.string().optional(),
  tool: z.string(),
  input: z.record(z.string(), z.unknown()),
  lastUserMessage: z.string().optional(),
  cwd: z.string().refine(isAbsolute).optional(),
  repository: repositorySchema.optional(),
  mcpServers: z.array(mcpServerSchema).optional(),
  writtenFiles: z.array(writtenFileSchema).optional(),
});

export const decisionRulesCorpusSchema = z.object({
  cwd: z.string().refine(isAbsolute),
  repository: repositorySchema,
  lastUserMessage: z.string(),
  mcpServers: z.array(mcpServerSchema).optional(),
  cases: z.array(caseSchema).min(1),
});
