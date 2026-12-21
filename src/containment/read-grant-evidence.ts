import type { KeyOptions } from '../config/types.ts';
import type { CheckoutReader } from '../git/types.ts';
import type { ActionRequest } from '../request/types.ts';
import type { JudgeEvidence } from '../types.ts';
import { readActionWrittenFiles } from './read-action-written-files.ts';

interface GrantContext {
  readonly request: ActionRequest;
  readonly options: Readonly<KeyOptions>;
  readonly readCheckout: CheckoutReader;
}

// The evidence of a containment grant for the judge. The review of a Jev deny
// carries the status of the written files, so a grant with no such review gets
// them here.
export async function readGrantEvidence(
  ctx: Readonly<GrantContext>,
  grant: Readonly<JudgeEvidence> | undefined,
  review: Readonly<Pick<JudgeEvidence, 'writtenFiles'>> | null,
): Promise<JudgeEvidence | undefined> {
  if (grant === undefined || review?.writtenFiles !== undefined) {
    return grant;
  }

  return {
    ...grant,
    writtenFiles: await readActionWrittenFiles(ctx.request, ctx.options, ctx.readCheckout),
  };
}
