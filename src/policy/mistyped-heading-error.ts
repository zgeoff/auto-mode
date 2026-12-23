import type { MistypedHeading } from './find-mistyped-tier-heading.ts';

export class MistypedHeadingError extends Error {
  readonly path: string;

  readonly heading: MistypedHeading;

  constructor(path: string, heading: MistypedHeading) {
    const expected = heading.expected.map((each) => `"${each}"`).join(' or ');

    super(
      `${path} line ${String(heading.line)} has the heading "${heading.written}", so the rules under it would be ignored; write ${expected}`,
    );

    this.name = 'MistypedHeadingError';
    this.path = path;
    this.heading = heading;
  }
}
