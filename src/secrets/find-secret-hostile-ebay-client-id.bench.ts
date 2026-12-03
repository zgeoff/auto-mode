import { defineBench } from '@zgeoff/rig/bench';
import { findSecret } from './find-secret.ts';

const text = `-prd-${'-'.repeat(20_000)}`;

export default defineBench({
  name: 'scan the ebay-client-id hostile input',
  budget: '50ms',
  run: () => {
    findSecret({ text, path: null });
  },
});
