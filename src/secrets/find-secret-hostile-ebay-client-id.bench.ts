import { defineBench } from '@zgeoff/rig/bench';
import { findSecret } from './find-secret.ts';

// This input once made the ebay-client-id rule backtrack.
const text = `-prd-${'-'.repeat(20_000)}`;

export default defineBench({
  name: 'scan the ebay-client-id hostile input',
  budget: '50ms',
  run: () => {
    findSecret({ text, path: null });
  },
});
