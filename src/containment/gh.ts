import type { ProgramEntry, WriteRule } from './program-table.ts';

const GH_REPO_OPTIONS = ['-R', '--repo'];

const PULL_REQUEST_WRITE: WriteRule = {
  operands: ['first'],
  role: 'pull-request',
  repoOptions: GH_REPO_OPTIONS,
  finding: { kind: 'remote-write' },
};

// The value options of each gh pr write command, from gh 2.102. A short flag can
// take a value under one command and none under another: `-m` names a milestone
// for `edit` and picks the merge method for `merge`.
const GH_PULL_REQUEST: ProgramEntry = {
  subcommands: {
    comment: {
      valueOptions: [...GH_REPO_OPTIONS, '-b', '--body', '-F', '--body-file', '--attach'],
      writes: [PULL_REQUEST_WRITE],
    },
    merge: {
      valueOptions: [
        ...GH_REPO_OPTIONS,
        '-A',
        '--author-email',
        '-b',
        '--body',
        '-F',
        '--body-file',
        '--match-head-commit',
        '-t',
        '--subject',
      ],
      writes: [
        {
          ...PULL_REQUEST_WRITE,
          role: 'pull-request-merge',
          ungrantFlags: [/^--admin(?:=|$)/u],
        },
      ],
    },
    edit: {
      valueOptions: [
        ...GH_REPO_OPTIONS,
        '--add-assignee',
        '--add-label',
        '--add-project',
        '--add-reviewer',
        '--attach',
        '-B',
        '--base',
        '-b',
        '--body',
        '-F',
        '--body-file',
        '-m',
        '--milestone',
        '--remove-assignee',
        '--remove-label',
        '--remove-project',
        '--remove-reviewer',
        '-t',
        '--title',
      ],
      writes: [PULL_REQUEST_WRITE],
    },
    close: { valueOptions: [...GH_REPO_OPTIONS, '-c', '--comment'], writes: [PULL_REQUEST_WRITE] },
    review: {
      valueOptions: [...GH_REPO_OPTIONS, '-b', '--body', '-F', '--body-file'],
      writes: [PULL_REQUEST_WRITE],
    },
    ready: { valueOptions: GH_REPO_OPTIONS, writes: [PULL_REQUEST_WRITE] },
    reopen: { valueOptions: [...GH_REPO_OPTIONS, '-c', '--comment'], writes: [PULL_REQUEST_WRITE] },
  },
};

const GH_API_FIELDS = ['-f', '-F', '--field', '--raw-field', '--input'];

const FORGE_WRITE: WriteRule = {
  operands: ['first'],
  role: 'forge-path',
  credentialPattern: /secret|collaborator|protection|key|permission/u,
  finding: { kind: 'remote-write' },
};

// gh api sends fields as a POST body unless the method is GET, which turns them
// into query parameters.
const GH_API: ProgramEntry = {
  valueOptions: [
    ...GH_API_FIELDS,
    '-X',
    '--method',
    '-H',
    '--header',
    '-q',
    '--jq',
    '-t',
    '--template',
    '--hostname',
    '-p',
    '--preview',
    '--cache',
  ],
  subcommands: {
    graphql: {
      writes: [
        {
          words: [/\bmutation\b/u],
          finding: { kind: 'remote-write', target: 'gh api graphql mutation' },
        },
      ],
    },
  },
  writes: [
    {
      ...FORGE_WRITE,
      optionValue: { options: ['-X', '--method'], value: /^(?:POST|PUT|PATCH|DELETE)$/iu },
    },
    { ...FORGE_WRITE, flags: GH_API_FIELDS, readFlags: ['-X', '--method'] },
  ],
};

const GH_READS: Readonly<Record<string, ProgramEntry>> = {
  list: {},
  view: {},
  clone: {},
  status: {},
  checks: {},
  diff: {},
};

const REMOTE_WRITE: ProgramEntry = { writes: [{ finding: { kind: 'remote-write' } }] };

const GH_REMOTE_GROUP: ProgramEntry = {
  subcommands: GH_READS,
  otherSubcommand: { entry: REMOTE_WRITE },
};

const DOWNLOAD_TARGETS = ['-D', '--dir', '-O', '--output'];

const GH_RELEASE_DOWNLOAD: ProgramEntry = {
  valueOptions: [...GH_REPO_OPTIONS, ...DOWNLOAD_TARGETS, '-A', '--archive', '-p', '--pattern'],

  // gh prints the file for `-O -`, and names it itself for an empty value.
  writes: [
    { options: ['-D', '--dir'] },
    {
      options: ['-O', '--output'],
      optionValue: { options: ['-O', '--output'], value: /^(?!-?$)/u },
    },
    { directory: true, readFlags: DOWNLOAD_TARGETS },
    { directory: true, optionValue: { options: DOWNLOAD_TARGETS, value: /^$/u } },
  ],
};

const CREDENTIAL_WRITE: ProgramEntry = { writes: [{ finding: { kind: 'credential' } }] };

const GH_CREDENTIAL_GROUP: ProgramEntry = {
  subcommands: GH_READS,
  otherSubcommand: { entry: CREDENTIAL_WRITE },
};

export const GH: ProgramEntry = {
  subcommands: {
    pr: GH_PULL_REQUEST,
    issue: GH_REMOTE_GROUP,
    api: GH_API,
    auth: {
      subcommands: { refresh: CREDENTIAL_WRITE, login: CREDENTIAL_WRITE, logout: CREDENTIAL_WRITE },
    },
    secret: GH_CREDENTIAL_GROUP,
    variable: { ...GH_CREDENTIAL_GROUP, subcommands: { ...GH_READS, get: {} } },
    'ssh-key': GH_CREDENTIAL_GROUP,
    'gpg-key': GH_CREDENTIAL_GROUP,
    gist: GH_REMOTE_GROUP,
    release: { ...GH_REMOTE_GROUP, subcommands: { ...GH_READS, download: GH_RELEASE_DOWNLOAD } },
    repo: GH_REMOTE_GROUP,
    ruleset: { ...GH_REMOTE_GROUP, subcommands: { ...GH_READS, check: {} } },
    label: GH_REMOTE_GROUP,
    workflow: GH_REMOTE_GROUP,
  },
};
