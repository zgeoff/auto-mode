import { expect, test } from 'bun:test';
import { pickPublishAction } from './pick-publish-action.ts';

function setupTest() {
  return {
    registry: {
      exitCode: 0,
      stdout: '{"versions":["2.3.0"],"dist-tags":{"latest":"2.3.0"}}',
      stderr: '',
    },
  };
}

test('it publishes a version newer than latest that npm lacks', () => {
  const ctx = setupTest();

  expect(
    pickPublishAction({ name: 'widget', version: '2.4.0', registry: ctx.registry }),
  ).toStrictEqual({
    kind: 'publish',
    latest: true,
    reason: "widget@2.4.0 is newer than npm's latest, 2.3.0, and missing",
  });
});

test('it skips a version that npm holds already', () => {
  const ctx = setupTest();

  expect(
    pickPublishAction({ name: 'widget', version: '2.3.0', registry: ctx.registry }),
  ).toStrictEqual({ kind: 'skip', reason: 'widget@2.3.0 is on npm already' });
});

test('it publishes a version older than latest that never reached npm, without moving latest', () => {
  const ctx = setupTest();

  expect(
    pickPublishAction({ name: 'widget', version: '2.2.0', registry: ctx.registry }),
  ).toStrictEqual({
    kind: 'publish',
    latest: false,
    reason: "widget@2.2.0 is missing from npm and older than npm's latest, 2.3.0",
  });
});

test('it fails when npm cannot reach the registry', () => {
  expect(
    pickPublishAction({
      name: 'widget',
      version: '2.4.0',
      registry: { exitCode: 1, stdout: '', stderr: 'npm error network\n' },
    }),
  ).toStrictEqual({
    kind: 'fail',
    reason: 'npm view widget failed: exit 1: npm error network',
  });
});

test('it fails when npm answers without a latest version', () => {
  expect(
    pickPublishAction({
      name: 'widget',
      version: '2.4.0',
      registry: { exitCode: 0, stdout: '{"versions":[]}', stderr: '' },
    }),
  ).toStrictEqual({
    kind: 'fail',
    reason: 'npm view widget failed: exit 0: {"versions":[]}',
  });
});
