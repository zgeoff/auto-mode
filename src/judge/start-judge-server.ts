import { randomBytes } from 'node:crypto';
import { chmod, mkdir, rename, rm, stat } from 'node:fs/promises';
import { connect, createServer } from 'node:net';
import type { Server, Socket } from 'node:net';
import { dirname, join } from 'node:path';
import { createBackgroundWork } from '@zgeoff/std';
import type * as z from 'zod';
import { judgeServerRequestSchema } from './judge-server-request-schema.ts';
import type { judgeServerResponseSchema } from './judge-server-response-schema.ts';
import { startJudgeSession } from './start-judge-session.ts';
import type { JudgeSession } from './types.ts';

export interface JudgeServer {
  readonly closed: Promise<void>;
  readonly stop: () => void;
}

export interface JudgeServerOptions {
  readonly socketPath: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly idleMs: number;
}

// Every connection has closed by the time the server stops its work.
const STOP_LIMIT_MS = 1000;

export async function startJudgeServer(
  options: Readonly<JudgeServerOptions>,
): Promise<JudgeServer | null> {
  await mkdir(dirname(options.socketPath), { recursive: true, mode: 0o700 });

  const answering = await isAnswering(options.socketPath);

  if (answering) {
    return null;
  }

  const server = createServer();
  const session = startJudgeSession(options.env);
  const closed = Promise.withResolvers<void>();
  let ownIno: number | null = null;
  let idleTimer: NodeJS.Timeout | null = null;
  let active = 0;
  let stopped = false;

  const background = createBackgroundWork({
    onError: (error, label) => {
      console.error(`auto-mode: ${label} failed`, error);
    },
  });

  const closeSocket = async (): Promise<void> => {
    const outcome = await background.stop(STOP_LIMIT_MS);

    if (outcome.unfinished.length > 0) {
      console.error('auto-mode: the judge server stopped with work unfinished', outcome.unfinished);
    }

    await removeOwnSocket(options.socketPath, ownIno);
  };

  const stop = (): void => {
    if (stopped) {
      return;
    }

    stopped = true;

    if (idleTimer !== null) {
      clearTimeout(idleTimer);
    }

    session.stop();

    server.close(() => {
      // Resolving with the removal rejects `closed` when the removal fails.
      closed.resolve(closeSocket());
    });
  };

  const waitIdle = (): void => {
    idleTimer = setTimeout(stop, options.idleMs);

    idleTimer.unref();
  };

  const runConnection = async (socket: Socket): Promise<void> => {
    active += 1;

    if (idleTimer !== null) {
      clearTimeout(idleTimer);

      idleTimer = null;
    }

    try {
      await runReview(socket, session);
    } catch (error) {
      // Closing without an answer fails the client's review, which keeps its deny.
      socket.destroy();
      throw error;
    } finally {
      active -= 1;

      if (active === 0) {
        waitIdle();
      }
    }
  };

  server.on('connection', (socket) => {
    background.run('answer a judge review', () => runConnection(socket));
  });

  // A Unix socket path has a short length limit, and a rename replaces the path
  // in one step.
  const listenPath = join(dirname(options.socketPath), `j-${randomBytes(4).toString('hex')}`);

  await startListening(server, listenPath);
  await chmod(listenPath, 0o600);

  const own = await stat(listenPath);

  ownIno = own.ino;

  await rename(listenPath, options.socketPath);

  const current = await stat(options.socketPath).catch(() => null);

  if (current?.ino !== own.ino) {
    stop();

    return null;
  }

  waitIdle();

  return { closed: closed.promise, stop };
}

function isAnswering(socketPath: string): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = connect(socketPath);

    probe.once('connect', () => {
      probe.destroy();

      resolve(true);
    });

    probe.once('error', () => {
      resolve(false);
    });
  });
}

async function removeOwnSocket(socketPath: string, ino: number | null): Promise<void> {
  const current = await stat(socketPath).catch(() => null);

  if (ino !== null && current?.ino === ino) {
    await rm(socketPath, { force: true });
  }
}

const MAX_REQUEST_BYTES = 4_194_304;

async function runReview(socket: Socket, session: JudgeSession): Promise<void> {
  const controller = new AbortController();

  let answered = false;

  const stopUnanswered = (): void => {
    if (!answered) {
      controller.abort();
    }
  };

  socket.on('end', stopUnanswered);
  socket.on('close', stopUnanswered);
  socket.on('error', () => {});

  const line = await readLine(socket, MAX_REQUEST_BYTES);

  const request = judgeServerRequestSchema.safeParse(parseJSON(line));

  if (!request.success) {
    answered = true;

    writeResponse(socket, { kind: 'failure', aborted: false, message: 'malformed request' });

    return;
  }

  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(request.data.timeoutMs)]);
  let response: z.output<typeof judgeServerResponseSchema>;

  try {
    const reply = await session.review(
      { model: request.data.model, endpoint: request.data.endpoint },
      { system: request.data.system, user: request.data.user },
      signal,
    );

    response = { kind: 'reply', ...reply };
  } catch (error) {
    response = {
      kind: 'failure',
      aborted: signal.aborted,
      message: error instanceof Error ? error.message : String(error),
    };
  }

  answered = true;

  writeResponse(socket, response);
}

function readLine(socket: Socket, maxBytes: number): Promise<string> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let size = 0;

    const stopReading = (): void => {
      socket.off('data', onData);
      socket.off('end', stopReading);
      socket.off('close', stopReading);

      resolve(Buffer.concat(chunks).toString('utf8').split('\n')[0] ?? '');
    };

    const onData = (chunk: Buffer): void => {
      chunks.push(chunk);

      size += chunk.length;

      if (size > maxBytes || chunk.includes(10)) {
        stopReading();
      }
    };

    socket.on('data', onData);
    socket.once('end', stopReading);
    socket.once('close', stopReading);
  });
}

function parseJSON(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function writeResponse(socket: Socket, response: z.output<typeof judgeServerResponseSchema>): void {
  if (!socket.destroyed) {
    socket.end(`${JSON.stringify(response)}\n`);
  }
}

function startListening(server: Server, socketPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once('error', reject);

    server.listen(socketPath, () => {
      server.off('error', reject);

      resolve();
    });
  });
}
