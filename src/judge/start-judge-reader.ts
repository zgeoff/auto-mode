import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import { createBackgroundWork, systemClock } from '@zgeoff/std';
import type { Clock } from '@zgeoff/std';

export interface JudgeReaderOptions {
  readonly messages: AsyncIterable<SDKMessage>;
  readonly onMessage: (message: SDKMessage) => void;

  // Runs when the stream ends or fails. It must not stop the reader, which
  // would then wait for itself.
  readonly onEnd: () => void;

  readonly clock?: Pick<Clock, 'schedule'>;
}

export interface JudgeReader {
  readonly stop: () => Promise<void>;
}

// Closing the stream ends the read at once.
const STOP_LIMIT_MS = 1000;

export function startJudgeReader(options: Readonly<JudgeReaderOptions>): JudgeReader {
  const reading = createBackgroundWork({
    clock: options.clock ?? systemClock,
    onError: () => {
      options.onEnd();
    },
  });

  let stopped: Promise<void> | null = null;

  reading.run('read the judge replies', async () => {
    for await (const message of options.messages) {
      options.onMessage(message);
    }

    options.onEnd();
  });

  const stopReading = async (): Promise<void> => {
    const outcome = await reading.stop(STOP_LIMIT_MS);

    if (outcome.unfinished.length > 0) {
      console.error(
        'auto-mode: the judge session stopped with work unfinished',
        outcome.unfinished,
      );
    }
  };

  return {
    stop: () => {
      stopped ??= stopReading();

      return stopped;
    },
  };
}
