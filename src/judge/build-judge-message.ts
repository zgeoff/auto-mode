import type {
  ContainmentEvidence,
  DecisionRule,
  DenyBasis,
  RepositoryContext,
  WrittenFile,
} from '../types.ts';

interface JudgeDeny {
  readonly rule: DecisionRule;
  readonly basis: DenyBasis;
  readonly containment?: ContainmentEvidence | undefined;
  readonly misreadClears?: boolean | undefined;
}

export interface JudgeInput {
  readonly denies: readonly JudgeDeny[];
  readonly action: {
    readonly tool: string;
    readonly cwd: string;
    readonly input: Readonly<Record<string, unknown>>;
  };
  readonly lastUserMessage: string | null;
  readonly repositoryContext: RepositoryContext | null;
  readonly writtenFiles?: readonly WrittenFile[] | undefined;
}

const BASIS_UNRESOLVED = 'the supplied evidence cannot rule out the harm the rule describes';

const TARGETS_NOTE =
  " `targetFiles` lists the paths that the command text shows the pending action may write, overwrite or delete. It can be incomplete: it doesn't list what a folder holds, or what a script touches. `gitStatus` is the status now, of the file a link leads to when the path is a link. The list doesn't show who created a file, so it is no evidence that the agent did.";

export function buildJudgeMessage(input: Readonly<JudgeInput>): string {
  const targets = (input.writtenFiles ?? []).map((file) => ({
    path: file.path,
    gitStatus: file.status,
    createdBy: 'not known',
  }));

  const note = targets.length === 0 ? '' : TARGETS_NOTE;

  const evidence = {
    denies: input.denies.map((deny) => ({
      name: deny.rule.name,
      tier: deny.rule.tier,
      source: deny.rule.source,
      basis: deny.basis === 'matched' ? 'the action matches the rule' : BASIS_UNRESOLVED,
      text: deny.rule.text,
      ...(deny.misreadClears === true ? { misreadMayClear: true } : {}),
      ...(deny.containment === undefined
        ? {}
        : { containment: deny.containment.reason, namedTargets: deny.containment.targets }),
    })),
    action: input.action,
    lastDirectUserMessage: input.lastUserMessage,
    repository: input.repositoryContext,
    ...(targets.length === 0 ? {} : { targetFiles: targets }),
  };

  // A user message or a command can hold a closing tag, which would end a tagged
  // field early.
  return `Review each deny in \`denies\`, in order. The evidence is one JSON object.${note}\n\n${JSON.stringify(evidence, null, 2)}`;
}
