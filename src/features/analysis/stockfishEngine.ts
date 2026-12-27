import { t } from '../../i18n';
import { createAbortError } from '../../lib/abort';
import { normalizeFen } from './fen';
import type { EngineClient, EngineEvalRequest, EngineEvaluation } from './types';
import { parseBestMove, parseInfoLine, type BestMoveInfo, type UciInfo } from './uci';

export const DEFAULT_ENGINE_URL = '/engine/stockfish-19-lite-single.js';

export interface EngineWorkerMessageEvent {
  data: unknown;
}

export interface EngineWorker {
  onmessage: ((event: EngineWorkerMessageEvent) => void) | null;
  onerror: ((event: unknown) => void) | null;
  postMessage(message: string): void;
  terminate(): void;
}

export function createBrowserEngineWorker(url: string = DEFAULT_ENGINE_URL): EngineWorker {
  return new Worker(url) as unknown as EngineWorker;
}

export interface StockfishEngineOptions {
  createWorker?: () => EngineWorker;
}

interface PendingJob {
  fen: string;
  depth: number;
  resolve: (value: EngineEvaluation) => void;
  reject: (error: unknown) => void;
  cleanup: () => void;
  aborted: boolean;
}

/**
 * Browser Web Worker wrapper around the single-threaded Stockfish WASM build.
 * Requests are serialized through one UCI session and can be cancelled with an
 * AbortSignal (the wrapper sends `stop` and waits for `bestmove` before
 * starting the next queued request).
 */
export class StockfishEngine implements EngineClient {
  private readonly createWorker: () => EngineWorker;
  private worker: EngineWorker | null = null;
  private disposed = false;
  private ready = false;
  private queue: PendingJob[] = [];
  private active: PendingJob | null = null;
  private info: UciInfo | null = null;

  constructor(options: StockfishEngineOptions = {}) {
    this.createWorker = options.createWorker ?? createBrowserEngineWorker;
  }

  evaluate(request: EngineEvalRequest): Promise<EngineEvaluation> {
    if (this.disposed) {
      return Promise.reject(new Error(t('common.engineErrors.disposed')));
    }
    if (!Number.isInteger(request.depth) || request.depth < 1) {
      return Promise.reject(new Error(t('common.engineErrors.depth')));
    }
    const fen = normalizeFen(request.fen);
    if (!fen) {
      return Promise.reject(new Error(t('common.engineErrors.invalidFen')));
    }
    if (request.signal?.aborted) {
      return Promise.reject(createAbortError());
    }

    return new Promise<EngineEvaluation>((resolve, reject) => {
      const job: PendingJob = {
        fen,
        depth: request.depth,
        resolve,
        reject,
        cleanup: () => {},
        aborted: false,
      };
      const signal = request.signal;
      const onAbort = () => this.handleAbort(job);
      signal?.addEventListener('abort', onAbort, { once: true });
      job.cleanup = () => signal?.removeEventListener('abort', onAbort);

      this.queue.push(job);
      try {
        this.startWorkerIfNeeded();
        this.processQueue();
      } catch (error) {
        this.handleWorkerError(this.toWorkerError(error));
      }
    });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const error = new Error(t('common.engineErrors.disposed'));
    const active = this.active;
    const queued = this.queue;
    this.active = null;
    this.queue = [];
    this.info = null;
    this.ready = false;

    const worker = this.worker;
    this.worker = null;
    if (worker) {
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
    }

    if (active) {
      active.cleanup();
      active.reject(error);
    }
    for (const job of queued) {
      job.cleanup();
      job.reject(error);
    }
  }

  private startWorkerIfNeeded(): void {
    if (this.worker || this.disposed) return;
    const worker = this.createWorker();
    this.worker = worker;
    worker.onmessage = (event) => this.handleMessage(event.data);
    worker.onerror = () => this.handleWorkerError(new Error(t('common.engineErrors.workerLoad')));
    worker.postMessage('uci');
  }

  private handleMessage(data: unknown): void {
    if (typeof data !== 'string') return;
    for (const rawLine of data.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (line === '') continue;

      if (!this.ready) {
        if (line === 'uciok') {
          this.ready = true;
          this.processQueue();
        }
        continue;
      }

      if (line.startsWith('info')) {
        const update = parseInfoLine(line);
        if (update) {
          this.info = { ...(this.info ?? {}), ...update };
        }
        continue;
      }

      const best = parseBestMove(line);
      if (best) this.finishActive(best);
    }
  }

  private processQueue(): void {
    if (this.disposed || this.active || !this.ready) return;
    const worker = this.worker;
    if (!worker) return;

    const job = this.queue.shift();
    if (!job) return;
    this.active = job;
    this.info = null;
    try {
      worker.postMessage(`position fen ${job.fen}`);
      worker.postMessage(`go depth ${job.depth}`);
    } catch (error) {
      this.handleWorkerError(this.toWorkerError(error));
    }
  }

  private toWorkerError(error: unknown): Error {
    return error instanceof Error ? error : new Error(t('common.engineErrors.workerComm'));
  }

  private handleAbort(job: PendingJob): void {
    job.aborted = true;
    if (this.active === job) {
      try {
        this.worker?.postMessage('stop');
      } catch (error) {
        this.handleWorkerError(this.toWorkerError(error));
      }
      return;
    }
    const index = this.queue.indexOf(job);
    if (index >= 0) this.queue.splice(index, 1);
    job.cleanup();
    job.reject(createAbortError());
  }

  private finishActive(best: BestMoveInfo): void {
    const job = this.active;
    if (!job) return;
    this.active = null;
    const info = this.info;
    this.info = null;
    job.cleanup();

    if (job.aborted) {
      job.reject(createAbortError());
    } else if (!info?.score) {
      job.reject(new Error(t('common.engineErrors.noEvaluation')));
    } else {
      job.resolve({
        score: info.score,
        bestMove: best.bestMove,
        pv: info.pv ?? [],
        depth: info.depth ?? job.depth,
      });
    }
    this.processQueue();
  }

  private handleWorkerError(error: Error): void {
    const active = this.active;
    const queued = this.queue;
    this.active = null;
    this.queue = [];
    this.info = null;
    this.ready = false;

    const worker = this.worker;
    this.worker = null;
    if (worker) {
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
    }

    if (active) {
      active.cleanup();
      active.reject(error);
    }
    for (const job of queued) {
      job.cleanup();
      job.reject(error);
    }
  }
}
