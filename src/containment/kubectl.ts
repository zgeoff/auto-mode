import type { ProgramEntry } from './program-table.ts';

// Every option of kubectl 1.35 that takes the next word as its value, for the
// commands here. A missing one would let its value pass for `--dry-run`.
const VALUE_OPTIONS = [
  '--as',
  '--as-group',
  '--as-uid',
  '--as-user-extra',
  '--cache-dir',
  '--certificate-authority',
  '--client-certificate',
  '--client-key',
  '--cluster',
  '--context',
  '--kubeconfig',
  '--kuberc',
  '--log-flush-frequency',
  '-n',
  '--namespace',
  '--password',
  '--profile',
  '--profile-output',
  '--request-timeout',
  '-s',
  '--server',
  '--tls-server-name',
  '--token',
  '--user',
  '--username',
  '-v',
  '--v',
  '--vmodule',
];

const WRITE: ProgramEntry = {
  valueOptions: [
    ...VALUE_OPTIONS,
    '--applyset',
    '--current-replicas',
    '--field-manager',
    '--field-selector',
    '-f',
    '--filename',
    '--grace-period',
    '-k',
    '--kustomize',
    '-o',
    '--output',
    '-p',
    '--patch',
    '--patch-file',
    '--prune-allowlist',
    '--raw',
    '--replicas',
    '--resource-version',
    '-l',
    '--selector',
    '--subresource',
    '--template',
    '--timeout',
    '--type',
  ],
  writes: [
    {
      readFlags: [/^--dry-run(?:=(?:client|server))?$/u],
      unlessFlags: [/^--dry-run=(?!(?:client|server)$)/u, '--raw'],
      finding: { kind: 'remote-write', target: 'kubectl write' },
    },
  ],
};

export const KUBECTL: ProgramEntry = {
  valueOptions: VALUE_OPTIONS,
  subcommands: { apply: WRITE, delete: WRITE, replace: WRITE, patch: WRITE, scale: WRITE },
};
