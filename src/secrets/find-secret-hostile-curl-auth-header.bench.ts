import { defineBench } from '@zgeoff/rig/bench';
import { findSecret } from './find-secret.ts';

// This input once made the curl-auth-header rule backtrack.
const text = `curl -H ${'curl '.repeat(4000)}`;

export default defineBench({
  name: 'scan the curl-auth-header hostile input',
  budget: '50ms',
  run: () => {
    findSecret({ text, path: null });
  },
});
