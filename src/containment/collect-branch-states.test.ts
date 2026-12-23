import { expect, test } from 'bun:test';
import { collectSeparators } from '../shell/collect-separators.ts';
import { collectShellCommands } from '../shell/collect-shell-commands.ts';
import { collectBranchStates } from './collect-branch-states.ts';

test.each([
  ['git push', { created: [], current: null, isSwitched: false }],
  [
    'git switch -c x && git push',
    { created: [{ name: 'x', directory: '/repo' }], current: 'x', isSwitched: true },
  ],
  [
    'git switch --create x && git push',
    { created: [{ name: 'x', directory: '/repo' }], current: 'x', isSwitched: true },
  ],
  [
    'git checkout -q -b x a && git push',
    { created: [{ name: 'x', directory: '/repo' }], current: 'x', isSwitched: true },
  ],
  [
    'git switch -c x && git push | tail',
    { created: [{ name: 'x', directory: '/repo' }], current: 'x', isSwitched: true },
  ],
  [
    'git switch -c x &&\n git push',
    { created: [{ name: 'x', directory: '/repo' }], current: 'x', isSwitched: true },
  ],
  [
    'git switch -c x && git checkout a -- b.ts && git push',
    { created: [{ name: 'x', directory: '/repo' }], current: 'x', isSwitched: true },
  ],
  [
    'git switch -c x; git push',
    { created: [{ name: 'x', directory: '/repo' }], current: null, isSwitched: true },
  ],
  [
    'git switch -c x\ngit push',
    { created: [{ name: 'x', directory: '/repo' }], current: null, isSwitched: true },
  ],
  [
    'git switch -c x || git push',
    { created: [{ name: 'x', directory: '/repo' }], current: null, isSwitched: true },
  ],
  [
    'git switch -c x && ls || git push',
    { created: [{ name: 'x', directory: '/repo' }], current: null, isSwitched: true },
  ],
  [
    'git switch -c x && git switch a && git push',
    { created: [{ name: 'x', directory: '/repo' }], current: null, isSwitched: true },
  ],
  [
    'git switch -c x && sh -c "git switch a" && git push',
    { created: [{ name: 'x', directory: '/repo' }], current: null, isSwitched: true },
  ],
  [
    'git switch -c x && git rebase b a && git push',
    { created: [{ name: 'x', directory: '/repo' }], current: null, isSwitched: true },
  ],
  [
    'git switch -c x && git branch -M a && git push',
    { created: [{ name: 'x', directory: '/repo' }], current: null, isSwitched: true },
  ],
  [
    'git -C ../b switch -c x && git push',
    { created: [{ name: 'x', directory: '/b' }], current: null, isSwitched: true },
  ],
  ['true || git switch -c x && git push', { created: [], current: null, isSwitched: true }],
  ['git switch -c x | tail && git push', { created: [], current: null, isSwitched: true }],
  ['git switch -C x && git push', { created: [], current: null, isSwitched: true }],
  ['git checkout -B x && git push', { created: [], current: null, isSwitched: true }],
  ['git switch -c "$X" && git push', { created: [], current: null, isSwitched: true }],
  [
    'git branch x && git push',
    { created: [{ name: 'x', directory: '/repo' }], current: null, isSwitched: false },
  ],
  ['git branch -d x && git push', { created: [], current: null, isSwitched: false }],
  [
    'git switch -c x && git checkout a -- && git push',
    { created: [{ name: 'x', directory: '/repo' }], current: null, isSwitched: true },
  ],
  [
    'git switch -c x; git switch -C x && git push',
    { created: [], current: null, isSwitched: true },
  ],
  [
    'git switch -c x; git branch -f x b && git push',
    { created: [], current: null, isSwitched: true },
  ],
  ['echo switch && git push', { created: [], current: null, isSwitched: false }],
  ['git switch a && git push', { created: [], current: null, isSwitched: true }],
])('it knows the branches when the push in %j runs', (command, expected) => {
  const states = collectBranchStates(
    command,
    collectShellCommands(command, '/repo', '/home/dev'),
    collectSeparators(command),
    '/repo',
  );

  const push = collectShellCommands(command, '/repo', '/home/dev').findIndex((entry) =>
    entry.words.includes('push'),
  );

  expect(states[push]).toStrictEqual(expected);
});
