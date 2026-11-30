import { defineBench } from '@zgeoff/rig/bench';
import { findSecret } from './find-secret.ts';

// These inputs once made a rule backtrack.
const hostileTexts = [
  `-prd-${'-'.repeat(20_000)}`,
  `curl${'curl '.repeat(4000)}`,
  `curl -H ${'curl '.repeat(4000)}`,
];

export default defineBench({
  name: 'scan hostile inputs',
  budget: '50ms',
  run: () => {
    for (const text of hostileTexts) {
      findSecret({ text, path: null });
    }
  },
});
