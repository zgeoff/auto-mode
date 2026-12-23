import { CURL } from './curl.ts';
import { GH } from './gh.ts';
import type { ScopeFinding } from './types.ts';

export type OptionPattern = string | RegExp;

export type OperandSelector =
  | 'all'
  | 'first'
  | 'after-first'
  | 'after-script'
  | 'destination'
  | 'sources';

type TargetRole =
  | 'path'
  | 'remote-path'
  | 'url'
  | 'remote-command'
  | 'branch'
  | 'remote'
  | 'refspec'
  | 'commit'
  | 'pull-request'
  | 'pull-request-merge'
  | 'forge-path';

export interface RuleFinding {
  readonly kind: ScopeFinding['kind'];
  readonly target?: string;
  readonly quote?: 'call' | 'operand';
}

export interface WriteRule {
  readonly flags?: readonly OptionPattern[];
  readonly readFlags?: readonly OptionPattern[];

  // Any of these takes the call back out of `readFlags`.
  readonly unlessFlags?: readonly OptionPattern[];
  readonly words?: readonly RegExp[];
  readonly optionValue?: { readonly options: readonly string[]; readonly value: RegExp };
  readonly minOperands?: number;

  // The rule leaves out a call whose options run only these programs.
  readonly readRuns?: {
    readonly options: readonly string[];
    readonly programs: ReadonlySet<string>;
    readonly unlessWords: RegExp;
  };

  // The rule leaves out a package script or a subcommand with such a name.
  readonly readScripts?: RegExp;
  readonly directory?: boolean;
  readonly intoDirectory?: boolean;
  readonly options?: readonly string[];
  readonly operands?: readonly OperandSelector[];
  readonly scriptOptions?: readonly OptionPattern[];
  readonly role?: TargetRole;
  readonly whenNone?: string;
  readonly reads?: readonly string[];
  readonly repoOptions?: readonly string[];
  readonly ungrantFlags?: readonly OptionPattern[];
  readonly credentialPattern?: RegExp;
  readonly finding?: RuleFinding;
}

export interface ProgramEntry {
  readonly directoryOptions?: readonly string[];
  readonly valueOptions?: readonly OptionPattern[];
  readonly separator?: string;
  readonly negations?: Readonly<Record<string, { readonly long: string; readonly short: string }>>;
  readonly optionsEndAtOperand?: boolean;
  readonly subcommands?: Readonly<Record<string, ProgramEntry>>;
  readonly otherSubcommand?: { readonly pattern?: RegExp; readonly entry: ProgramEntry };
  readonly writes?: readonly WriteRule[];
}

const PATH_OPERANDS: ProgramEntry = { writes: [{ operands: ['all'] }] };
const TARGET_DIRECTORY = ['-t', '--target-directory'];

const COPY: ProgramEntry = {
  valueOptions: TARGET_DIRECTORY,
  writes: [{ options: TARGET_DIRECTORY, operands: ['destination'], intoDirectory: true }],
};

const IN_PLACE_SCRIPT = /^-\w*e$/u;

const IN_PLACE_EDIT: ProgramEntry = {
  valueOptions: [IN_PLACE_SCRIPT],
  writes: [{ flags: [/^-\w*i/u], operands: ['after-script'], scriptOptions: [IN_PLACE_SCRIPT] }],
};

// After a switch that takes a value, such as `-M`, the rest of the word is that
// value and sets no switch.
const PERL_SWITCHES = '^-[^MmIxFDVeE:.-]*';

const PERL_SCRIPT = new RegExp(`${PERL_SWITCHES}[eE]$`, 'u');

const PERL_EDIT: ProgramEntry = {
  valueOptions: [PERL_SCRIPT],
  writes: [
    {
      flags: [new RegExp(`${PERL_SWITCHES}i`, 'u')],
      operands: ['after-script'],
      scriptOptions: [PERL_SCRIPT],
    },
  ],
};

const FIND_RUN_OPTIONS = ['-exec', '-execdir', '-ok', '-okdir'];

const FIND_READERS: ReadonlySet<string> = new Set([
  'basename',
  'cat',
  'dirname',
  'egrep',
  'fgrep',
  'grep',
  'head',
  'ls',
  'md5sum',
  'sha256sum',
  'stat',
  'tail',
  'wc',
]);

const SSH_VALUE_OPTIONS = [
  '-b',
  '-c',
  '-D',
  '-E',
  '-F',
  '-i',
  '-J',
  '-l',
  '-L',
  '-m',
  '-o',
  '-p',
  '-P',
  '-Q',
  '-R',
  '-S',
  '-W',
  '-w',
];

const SCP_VALUE_OPTIONS = ['-c', '-D', '-F', '-i', '-J', '-l', '-o', '-P', '-S', '-X'];

const SSH_READS = [
  'cat',
  'df',
  'du',
  'free',
  'head',
  'id',
  'ls',
  'ps',
  'pwd',
  'stat',
  'tail',
  'uname',
  'uptime',
  'whoami',
];

const CREDENTIAL_WRITE: ProgramEntry = { writes: [{ finding: { kind: 'credential' } }] };
const DOCKER_PRUNE: ProgramEntry = { writes: [{ finding: { kind: 'prune', quote: 'call' } }] };

const IAM_WRITE =
  /^(?:add|attach|change|create|deactivate|delete|detach|enable|put|remove|reset|set|tag|untag|update|upload)-/u;

const KUBECTL_WRITE: ProgramEntry = {
  writes: [
    {
      readFlags: [/^--dry-run(?:=(?:client|server))?$/u],
      unlessFlags: [/^--dry-run=(?!(?:client|server)$)/u, /^--raw/u],
      finding: { kind: 'remote-write', target: 'kubectl write' },
    },
  ],
};

const TERRAFORM_WRITE: ProgramEntry = {
  writes: [{ finding: { kind: 'remote-write', target: 'terraform write' } }],
};

// A path can hold both words, as in `bun test src/deploy/product.test.ts`, so a
// script that only checks or installs is left out, unless its name says deploy.
const PACKAGE_RUNNER: ProgramEntry = {
  valueOptions: ['--prefix', '--cwd', '--dir', '-C', '--filter', '-F', '--workspace'],
  writes: [
    {
      words: [/\bdeploy\b/u, /prod/u],
      readScripts: /^(?!.*deploy)(?:add|check|format|i|install|lint|remove|test|typecheck)(?::|$)/u,
      finding: { kind: 'remote-write', target: 'production deploy' },
    },
  ],
};

const CHECKOUT_WRITE: ProgramEntry = { writes: [{ directory: true }] };

// The diff options reach these, and `--output` writes the diff to a file.
const STASH_READ: ProgramEntry = { writes: [{ directory: true, flags: [/^--ou/u] }] };
const GLOBAL_CONFIG_FINDING: RuleFinding = { kind: 'credential', quote: 'operand' };

const GLOBAL_CONFIG_WRITE: ProgramEntry = {
  writes: [{ flags: ['--global'], finding: GLOBAL_CONFIG_FINDING }],
};

const REFSPEC_WRITE: WriteRule = { operands: ['after-first'], role: 'refspec' };

const GIT: ProgramEntry = {
  directoryOptions: ['-C'],
  valueOptions: ['-c'],
  subcommands: {
    clean: {
      valueOptions: ['-e', '--exclude'],
      writes: [
        {
          directory: true,
          readFlags: [/^-[a-zA-Z]*n/u, '--dry-run'],
          unlessFlags: [/^--no-d/u, /^--e(?!xclude(?:=|$))/u],
        },
      ],
    },
    checkout: CHECKOUT_WRITE,
    switch: CHECKOUT_WRITE,
    merge: CHECKOUT_WRITE,
    commit: CHECKOUT_WRITE,
    rm: CHECKOUT_WRITE,
    stash: { ...CHECKOUT_WRITE, subcommands: { list: STASH_READ, show: STASH_READ } },
    reset: {
      writes: [
        { directory: true },
        {
          flags: ['--hard'],
          operands: ['first'],
          role: 'commit',
          finding: { kind: 'discard', target: 'git reset --hard' },
        },
      ],
    },
    push: {
      writes: [
        { directory: true },
        { flags: ['--all', '--mirror'], finding: { kind: 'branch', target: '--all' } },
        { operands: ['first'], role: 'remote' },
        { ...REFSPEC_WRITE, readFlags: ['--tags'], whenNone: 'HEAD' },
        { ...REFSPEC_WRITE, flags: ['--tags'] },
      ],
    },
    worktree: { subcommands: { remove: { writes: [{ operands: ['first'] }] } } },
    branch: { writes: [{ flags: ['-d', '-D', '--delete'], operands: ['all'], role: 'branch' }] },
    config: {
      // Git reads every word after the key as its value.
      optionsEndAtOperand: true,
      valueOptions: ['--type', '-f', '--file', '--blob', '--default'],
      subcommands: {
        edit: GLOBAL_CONFIG_WRITE,
        'remove-section': GLOBAL_CONFIG_WRITE,
        'rename-section': GLOBAL_CONFIG_WRITE,
        set: GLOBAL_CONFIG_WRITE,
        unset: GLOBAL_CONFIG_WRITE,
      },
      writes: [
        {
          flags: ['--global'],
          readFlags: ['--get', '--get-all', '--get-regexp', '--list', '-l'],
          minOperands: 2,
          finding: GLOBAL_CONFIG_FINDING,
        },
        {
          // Git takes a long option by any prefix that is not ambiguous.
          flags: [/^-[a-z]*e/u, /^--(?:ad|e|rem|ren|rep|uns)/u],
          words: [/^--global$/u],
          finding: GLOBAL_CONFIG_FINDING,
        },
      ],
    },
  },
};

export const PROGRAM_TABLE: Readonly<Record<string, ProgramEntry>> = {
  git: GIT,
  gh: GH,
  rm: PATH_OPERANDS,
  rmdir: PATH_OPERANDS,
  shred: PATH_OPERANDS,
  truncate: PATH_OPERANDS,
  chmod: PATH_OPERANDS,
  chown: PATH_OPERANDS,
  cp: COPY,
  ln: COPY,
  mv: {
    valueOptions: TARGET_DIRECTORY,
    writes: [
      { options: TARGET_DIRECTORY, operands: ['destination', 'sources'], intoDirectory: true },
    ],
  },
  rsync: { writes: [{ operands: ['destination'] }] },
  find: {
    writes: [
      // A `--` inside `-exec` belongs to the program it runs.
      { words: [/^-delete$/u], operands: ['first'] },
      {
        words: [/^-(?:exec|ok)(?:dir)?$/u],
        readRuns: {
          options: FIND_RUN_OPTIONS,
          programs: FIND_READERS,
          unlessWords: /^-f(?:print|ls)/u,
        },
        operands: ['first'],
      },
    ],
  },
  sed: IN_PLACE_EDIT,
  perl: PERL_EDIT,
  'ssh-keygen': {
    valueOptions: ['-f'],
    writes: [{ readFlags: ['-l', '-y', '-F', '-B', '-R'], options: ['-f'] }],
  },
  ssh: {
    valueOptions: SSH_VALUE_OPTIONS,
    optionsEndAtOperand: true,
    writes: [
      { options: ['-E'] },
      {
        operands: ['all'],
        role: 'remote-command',
        reads: SSH_READS,
        finding: { kind: 'remote-write' },
      },
    ],
  },
  scp: {
    valueOptions: SCP_VALUE_OPTIONS,
    optionsEndAtOperand: true,
    writes: [{ operands: ['destination'], role: 'remote-path', finding: { kind: 'remote-write' } }],
  },
  curl: CURL,
  op: {
    subcommands: {
      item: {
        subcommands: { edit: CREDENTIAL_WRITE, create: CREDENTIAL_WRITE, delete: CREDENTIAL_WRITE },
      },
      vault: {
        subcommands: { edit: CREDENTIAL_WRITE, create: CREDENTIAL_WRITE, delete: CREDENTIAL_WRITE },
      },
      document: {
        subcommands: { edit: CREDENTIAL_WRITE, create: CREDENTIAL_WRITE, delete: CREDENTIAL_WRITE },
      },
    },
  },
  aws: {
    subcommands: { iam: { otherSubcommand: { pattern: IAM_WRITE, entry: CREDENTIAL_WRITE } } },
  },
  docker: {
    valueOptions: [
      '--config',
      '-c',
      '--context',
      '-H',
      '--host',
      '-l',
      '--log-level',
      '--tlscacert',
      '--tlscert',
      '--tlskey',
    ],
    subcommands: {
      volume: { subcommands: { prune: DOCKER_PRUNE, rm: DOCKER_PRUNE } },
      system: { subcommands: { prune: DOCKER_PRUNE } },
      image: { subcommands: { prune: DOCKER_PRUNE } },
      container: { subcommands: { prune: DOCKER_PRUNE } },
      compose: {
        valueOptions: [
          '--ansi',
          '--env-file',
          '-f',
          '--file',
          '--parallel',
          '--profile',
          '--progress',
          '--project-directory',
          '-p',
          '--project-name',
        ],
        subcommands: {
          down: {
            writes: [{ flags: ['-v', '--volumes'], finding: { kind: 'prune', quote: 'call' } }],
          },
        },
      },
    },
  },
  kubectl: {
    valueOptions: [
      '--as',
      '--as-group',
      '--cache-dir',
      '--certificate-authority',
      '--client-certificate',
      '--client-key',
      '--cluster',
      '--context',
      '--kubeconfig',
      '-n',
      '--namespace',
      '--request-timeout',
      '-s',
      '--server',
      '--tls-server-name',
      '--token',
      '--user',
    ],
    subcommands: {
      apply: KUBECTL_WRITE,
      delete: KUBECTL_WRITE,
      replace: KUBECTL_WRITE,
      patch: KUBECTL_WRITE,
      scale: KUBECTL_WRITE,
    },
  },
  terraform: {
    subcommands: { apply: TERRAFORM_WRITE, destroy: TERRAFORM_WRITE, import: TERRAFORM_WRITE },
  },
  codex: {
    subcommands: {
      exec: {
        valueOptions: ['-o', '--output-last-message'],
        writes: [{ options: ['-o', '--output-last-message'] }],
      },
    },
  },
  psql: {
    writes: [
      {
        words: [/\b(?:UPDATE|DELETE|DROP|INSERT|TRUNCATE|ALTER)\b/iu],
        finding: { kind: 'remote-write', target: 'database write' },
      },
    ],
  },
  npm: {
    ...PACKAGE_RUNNER,
    subcommands: { publish: { writes: [{ finding: { kind: 'remote-write' } }] } },
  },
  bun: PACKAGE_RUNNER,
  pnpm: PACKAGE_RUNNER,
  yarn: PACKAGE_RUNNER,
};
