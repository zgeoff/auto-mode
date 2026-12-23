import { expect, test } from 'bun:test';
import { isReadScript } from './is-read-script.ts';

test.each([
  'test src/deploy/build-product-list.test.ts',
  'test -t deploy ./src/products/index.test.ts',
  'run test src/products/deploy.test.ts',
  'run lint -- src/deploy/product.ts',
  'lint:fix src/deploy/product.ts',
  '--prefix ./products run test -- src/deploy/index.test.ts',
  '--filter=product-page typecheck deploy',
  'add --filter product-page @acme/deploy',
  'add @acme/deploy-prod@1.2.0',
  'test --preload ./setup.ts src/deploy/prod.test.ts',
])('it knows that %s only checks or installs', (command) => {
  expect(isReadScript(command.split(' '))).toBeTrue();
});

test.each([
  'run deploy --env production',
  'run deploy:prod',
  'run test:deploy:prod',
  'scripts/deploy.ts --prod',
  'test ./scripts/deploy-prod.ts',
  'test --preload=./deploy/prod.ts',
  'test --preload ./deploy/prod',
  'test --preload=./deploy/prod',
  'i ./deploy-prod-pkg',
  'i acme/deploy-prod',
  'i deploy-prod.tgz',
  'add git+ssh://git.example/deploy-prod.git',
  'run install deploy prod',
  '--tag test run deploy:prod',
  '-w deploy test --prod',
  '',
])('it does not vouch for %j', (command) => {
  expect(isReadScript(command.split(' '))).toBeFalse();
});
