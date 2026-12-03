import { defineRig } from '@zgeoff/rig';

export default defineRig({
  programs: {
    'auto-mode': {
      package: '.',
      source: 'src/cli.ts',
      build: 'bun scripts/ensure-build.ts',
      artifact: 'dist/cli.js',
    },
  },
});
