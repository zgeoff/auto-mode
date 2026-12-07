import { join } from 'node:path';
import * as z from 'zod';
import type { RecordedInput } from './define-experiment.ts';
import { jevReportSchema } from './jev-report-schema.ts';
import { judgeReportSchema } from './judge-report-schema.ts';
import { loadCorpus } from './load-corpus.ts';
import type {
  MeasurementCorpus,
  RecordedSample,
  RecordedSamples,
} from './load-measurement-sets.ts';
import type { LoadedRun } from './load-run.ts';
import { loadRun } from './load-run.ts';
import { replaySamplesSchema } from './replay-samples-schema.ts';
import { toHash } from './to-hash.ts';

export type RecordedSource =
  | { readonly kind: 'jev-report'; readonly root: 'repo' | 'results'; readonly path: string }
  | { readonly kind: 'judge-report'; readonly root: 'repo' | 'results'; readonly path: string }
  | { readonly kind: 'release'; readonly root: 'repo' | 'results'; readonly path: string }
  | {
      readonly kind: 'run';
      readonly root: 'repo' | 'results';
      readonly path: string;
      readonly stage: string;
      readonly corpus: MeasurementCorpus;
    };

export interface RecordedAnswers {
  readonly input: RecordedInput;
  readonly keyedBy?: 'id' | 'key';
  readonly answers: Readonly<Record<string, RecordedSamples>>;
}

const releasesSchema = replaySamplesSchema.extend({
  source: z.object({ model: z.string() }),
});

export interface RecordedDirs {
  readonly repoRoot: string;
  readonly resultsDir: string | null;
}

interface RecordedRun {
  readonly run: LoadedRun;
  readonly hash: string;
}

export type RecordedRuns = Map<string, Promise<RecordedRun>>;

export async function loadRecordedAnswers(
  source: Readonly<RecordedSource>,
  dirs: Readonly<RecordedDirs>,
  runs: RecordedRuns = new Map(),
): Promise<RecordedAnswers | null> {
  const root = source.root === 'repo' ? dirs.repoRoot : dirs.resultsDir;

  if (root === null) {
    return null;
  }

  const path = join(root, source.path);
  const label = `${source.root}:${source.path}`;

  const answers = new Map<string, Map<number, RecordedSample>>();

  const setAnswer = (id: string, sample: number, answer: RecordedSample): void => {
    const samples = answers.get(id) ?? new Map<number, RecordedSample>();

    if (samples.has(sample)) {
      throw new Error(`${label} records ${id} sample ${sample} twice.`);
    }

    samples.set(sample, answer);
    answers.set(id, samples);
  };

  if (source.kind === 'jev-report') {
    const report = await loadCorpus(path, jevReportSchema);

    for (const record of report.data.records) {
      setAnswer(record.case, record.sample - 1, {
        kind: 'jev-record',
        record,
        model: report.data.model,
      });
    }

    return {
      input: { path: label, hash: report.hash },
      answers: Object.fromEntries(
        [...answers].map(([id, samples]) => [id, Object.fromEntries(samples)]),
      ),
    };
  }

  if (source.kind === 'run') {
    const recorded = await loadSharedRun(runs, path);

    const run = recorded.run;
    const model = run.summary.config.models[source.stage];

    if (model === undefined) {
      throw new Error(`${label} names no model for the ${source.stage} stage.`);
    }

    const prefix = `${source.corpus}/`;

    for (const record of run.records) {
      if (record.stage === source.stage && record.caseKey.startsWith(prefix)) {
        setAnswer(record.caseKey.slice(prefix.length), record.sample, {
          kind: 'sample',
          record,
          model,
        });
      }
    }

    return {
      input: {
        path: `${label}#${source.stage}`,
        hash: recorded.hash,
      },
      keyedBy: 'key',
      answers: Object.fromEntries(
        [...answers].map(([id, samples]) => [id, Object.fromEntries(samples)]),
      ),
    };
  }

  if (source.kind === 'judge-report') {
    const report = await loadCorpus(path, judgeReportSchema);

    for (const record of report.data.records) {
      setAnswer(record.case, record.sample - 1, {
        kind: 'judge',
        record,
        model: report.data.model,
      });
    }

    return {
      input: { path: label, hash: report.hash },
      answers: Object.fromEntries(
        [...answers].map(([id, samples]) => [id, Object.fromEntries(samples)]),
      ),
    };
  }

  const report = await loadCorpus(path, releasesSchema);

  // A release recording repeats some samples; a repeat that agrees adds nothing.
  for (const [id, sample, released] of report.data.records) {
    const held = answers.get(id)?.get(sample);

    if (held?.kind !== 'release' || held.released !== (released === 1)) {
      setAnswer(id, sample, {
        kind: 'release',
        released: released === 1,
        model: report.data.source.model,
      });
    }
  }

  return {
    input: { path: label, hash: report.hash },
    answers: Object.fromEntries(
      [...answers].map(([id, samples]) => [id, Object.fromEntries(samples)]),
    ),
  };
}

function loadSharedRun(runs: RecordedRuns, path: string): Promise<RecordedRun> {
  const shared = runs.get(path) ?? loadRecordedRun(path);

  runs.set(path, shared);

  return shared;
}

async function loadRecordedRun(path: string): Promise<RecordedRun> {
  const run = await loadRun(path);

  return { run, hash: toHash(JSON.stringify([run.summary.runID, run.records])) };
}
