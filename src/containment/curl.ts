import type { OptionPattern, ProgramEntry, RuleFinding } from './program-table.ts';

const CURL_UPLOAD: RuleFinding = { kind: 'remote-write', target: 'curl upload' };

// With -G, curl sends the data flags as a query string on a GET. The cluster
// pattern stops at a flag that takes a value, because that flag consumes the
// rest of the cluster.
const CURL_GET_FLAGS: readonly OptionPattern[] = ['--get', /^-[^-AbcCdDeEFHKmoPQrtTuUwxXyYz]*G/u];

// A value such as `--get` after `--user-agent` is the value, not a flag.
const CURL_VALUE_OPTIONS = [
  ...'AbcCdDeEFHKmoPQrtTuUwxXyYz'.split('').map((letter) => `-${letter}`),
  ...[
    'user-agent',
    'cookie',
    'cookie-jar',
    'continue-at',
    'data',
    'data-ascii',
    'data-binary',
    'data-raw',
    'data-urlencode',
    'json',
    'dump-header',
    'referer',
    'cert',
    'form',
    'form-string',
    'header',
    'config',
    'max-time',
    'output',
    'proxy',
    'quote',
    'range',
    'request',
    'upload-file',
    'user',
    'write-out',
    'resolve',
    'connect-timeout',
    'retry',
    'limit-rate',
    'cacert',
    'key',
    'oauth2-bearer',
    'proxy-user',
    'interface',
    'output-dir',
    'url-query',
  ].map((name) => `--${name}`),
];

export const CURL: ProgramEntry = {
  valueOptions: CURL_VALUE_OPTIONS,
  separator: '--next',
  negations: { '--no-get': { long: '--get', short: 'G' } },
  writes: [
    {
      flags: [/^-[a-zA-Z]*d$/u, /^--(?:data\S*|json)$/u],
      readFlags: CURL_GET_FLAGS,
      operands: ['all'],
      role: 'url',
      finding: CURL_UPLOAD,
    },
    {
      flags: [/^-[a-zA-Z]*[FT]$/u, /^--(?:form|upload-file)$/u],
      operands: ['all'],
      role: 'url',
      finding: CURL_UPLOAD,
    },
    {
      optionValue: { options: ['-X', '--request'], value: /^(?:POST|PUT|PATCH|DELETE)$/u },
      operands: ['all'],
      role: 'url',
      finding: CURL_UPLOAD,
    },
  ],
};
