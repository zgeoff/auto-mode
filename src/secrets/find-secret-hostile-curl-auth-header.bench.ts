import { defineBench } from '@zgeoff/rig/bench';
import { findSecret } from './find-secret.ts';

const text = `curl -H ${'curl '.repeat(4000)}`;

export default defineBench({
  name: 'scan the curl-auth-header hostile input',
  budget: '50ms',
  run: () => {
    findSecret({ text, path: null });
  },
});
