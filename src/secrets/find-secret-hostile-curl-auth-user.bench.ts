import { defineBench } from '@zgeoff/rig/bench';
import { findSecret } from './find-secret.ts';

// This input once made the curl-auth-user rule backtrack.
const text = `curl${'curl '.repeat(4000)}`;

export default defineBench({
  name: 'scan the curl-auth-user hostile input',
  budget: '50ms',
  run: () => {
    findSecret({ text, path: null });
  },
});
