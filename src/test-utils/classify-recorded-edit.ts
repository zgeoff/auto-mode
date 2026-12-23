import { resolve } from 'node:path';
import { tryClassifyEdit } from 'auto-mode/eval';
import type { EditClassification } from 'auto-mode/eval';
import type { RecordedCall } from '../measure/check-cwd-containment.ts';
import type { RecordedRepository } from '../measure/read-cwd-task-scope.ts';
import { readCwdTaskScope } from '../measure/read-cwd-task-scope.ts';
import { buildStubEditFileReader } from './build-stub-edit-file-reader.ts';
import { buildMockHostEnvironment } from './factories/build-mock-host-environment.ts';

// A recording holds no links and no file content: every path is its own real
// path, git places every target in the cwd checkout, even one outside the
// scope's worktrees, and an Edit's file holds the text it replaces.
export async function classifyRecordedEdit(
  call: Readonly<RecordedCall>,
  repository: Readonly<RecordedRepository>,
): Promise<EditClassification | null> {
  const scope = await readCwdTaskScope(call.cwd, repository);

  const path = call.input['file_path'];
  const old = call.input['old_string'];

  const files =
    typeof path === 'string' && typeof old === 'string' ? { [resolve(call.cwd, path)]: old } : {};

  return tryClassifyEdit(
    { sessionID: '', cwd: call.cwd, toolName: call.tool, toolInput: call.input },
    scope,
    {
      host: buildMockHostEnvironment({ env: {}, home: scope.home }),
      config: {},
      reader: buildStubEditFileReader({ checkout: call.cwd, files }),
    },
  );
}
