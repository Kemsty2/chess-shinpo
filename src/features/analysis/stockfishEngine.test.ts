import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_ENGINE_URL,
  StockfishEngine,
  createBrowserEngineWorker,
  type EngineWorker,
  type EngineWorkerMessageEvent,
} from './stockfishEngine';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const AFTER_E4_FEN = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

class FakeWorker implements EngineWorker {
  onmessage: ((event: EngineWorkerMessageEvent) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  readonly messages: string[] = [];
  terminated = false;

  postMessage: (message: string) => void = (message: string) => {
    this.messages.push(message);
  };

  terminate(): void {
    this.terminated = true;
  }

  emit(data: unknown): void {
    this.onmessage?.({ data });
  }

  fail(): void {
    this.onerror?.(new Error('worker failed'));
  }
}

function setup() {
  const worker = new FakeWorker();
  const factory = vi.fn(() => worker);
  const engine = new StockfishEngine({ createWorker: factory });
  return { worker, factory, engine };
}

describe('StockfishEngine', () => {
  it('performs the UCI handshake, normalizes the FEN and parses info + bestmove', async () => {
    const { worker, factory, engine } = setup();
    const promise = engine.evaluate({
      fen: `${START_FEN.split(' ').slice(0, 4).join(' ')} 5 9`,
      depth: 8,
    });

    expect(factory).toHaveBeenCalledTimes(1);
    expect(worker.messages).toEqual(['uci']);

    worker.emit('uciok');
    expect(worker.messages).toEqual(['uci', `position fen ${START_FEN}`, 'go depth 8']);

    worker.emit('info depth 4 score cp 10 pv e2e4');
    worker.emit('info depth 8 score cp 25 nodes 400 nps 1000 pv d2d4 d7d5');
    worker.emit('bestmove d2d4 ponder d7d5');

    await expect(promise).resolves.toEqual({
      score: { type: 'cp', value: 25 },
      bestMove: 'd2d4',
      pv: ['d2d4', 'd7d5'],
      depth: 8,
    });
  });

  it('keeps the latest score when a later info line omits it', async () => {
    const { worker, engine } = setup();
    const promise = engine.evaluate({ fen: START_FEN, depth: 8 });
    worker.emit('uciok');
    worker.emit('info depth 6 score cp 12 pv e2e4');
    worker.emit('info depth 7 nodes 500 pv e2e4 e7e5');
    worker.emit('bestmove e2e4');

    await expect(promise).resolves.toMatchObject({
      score: { type: 'cp', value: 12 },
      bestMove: 'e2e4',
      pv: ['e2e4', 'e7e5'],
      depth: 7,
    });
  });

  it('parses multi-line worker messages and handles (none) best moves', async () => {
    const { worker, engine } = setup();
    const promise = engine.evaluate({ fen: START_FEN, depth: 4 });
    worker.emit('uciok');
    worker.emit('info string tablebase\ninfo depth 4 score mate 2 pv d1h5 f7f6\nbestmove (none)');

    await expect(promise).resolves.toEqual({
      score: { type: 'mate', value: 2 },
      bestMove: null,
      pv: ['d1h5', 'f7f6'],
      depth: 4,
    });
  });

  it('rejects when the engine finishes without an evaluation', async () => {
    const { worker, engine } = setup();
    const promise = engine.evaluate({ fen: START_FEN, depth: 4 });
    worker.emit('uciok');
    worker.emit('bestmove e2e4');

    await expect(promise).rejects.toThrow('Stockfish returned no evaluation.');
  });

  it('queues evaluations and starts the next one only after bestmove', async () => {
    const { worker, engine } = setup();
    const first = engine.evaluate({ fen: START_FEN, depth: 4 });
    const second = engine.evaluate({ fen: AFTER_E4_FEN, depth: 6 });

    worker.emit('uciok');
    expect(worker.messages).toEqual(['uci', `position fen ${START_FEN}`, 'go depth 4']);

    worker.emit('info depth 4 score cp 20 pv e2e4');
    worker.emit('bestmove e2e4');
    await expect(first).resolves.toMatchObject({ score: { type: 'cp', value: 20 } });

    expect(worker.messages).toEqual([
      'uci',
      `position fen ${START_FEN}`,
      'go depth 4',
      `position fen ${AFTER_E4_FEN}`,
      'go depth 6',
    ]);

    worker.emit('info depth 6 score cp -20 pv e7e5');
    worker.emit('bestmove e7e5');
    await expect(second).resolves.toMatchObject({
      score: { type: 'cp', value: -20 },
      bestMove: 'e7e5',
      depth: 6,
    });
  });

  it('aborts the active evaluation with stop and continues the queue', async () => {
    const { worker, engine } = setup();
    const controller = new AbortController();
    const first = engine.evaluate({ fen: START_FEN, depth: 20, signal: controller.signal });
    const second = engine.evaluate({ fen: AFTER_E4_FEN, depth: 4 });
    worker.emit('uciok');

    controller.abort();
    expect(worker.messages.at(-1)).toBe('stop');

    worker.emit('info depth 5 score cp 10 pv e2e4');
    worker.emit('bestmove e2e4');
    await expect(first).rejects.toMatchObject({ name: 'AbortError' });

    expect(worker.messages).toContain(`position fen ${AFTER_E4_FEN}`);
    worker.emit('info depth 4 score cp 0 pv e7e5');
    worker.emit('bestmove e7e5');
    await expect(second).resolves.toMatchObject({ bestMove: 'e7e5' });
  });

  it('rejects a queued evaluation immediately when aborted', async () => {
    const { worker, engine } = setup();
    const first = engine.evaluate({ fen: START_FEN, depth: 4 });
    const controller = new AbortController();
    const second = engine.evaluate({
      fen: AFTER_E4_FEN,
      depth: 4,
      signal: controller.signal,
    });
    worker.emit('uciok');

    controller.abort();
    await expect(second).rejects.toMatchObject({ name: 'AbortError' });

    worker.emit('info depth 4 score cp 10 pv e2e4');
    worker.emit('bestmove e2e4');
    await expect(first).resolves.toMatchObject({ bestMove: 'e2e4' });
    expect(worker.messages.filter((message) => message.startsWith('go depth'))).toHaveLength(1);
  });

  it('validates depth, FEN and pre-aborted signals before creating a worker', async () => {
    const { worker, factory, engine } = setup();
    const controller = new AbortController();
    controller.abort();

    await expect(engine.evaluate({ fen: START_FEN, depth: 0 })).rejects.toThrow(
      'Analysis depth must be a positive integer.',
    );
    await expect(engine.evaluate({ fen: START_FEN, depth: 2.5 })).rejects.toThrow(
      'Analysis depth must be a positive integer.',
    );
    await expect(engine.evaluate({ fen: 'not a fen', depth: 4 })).rejects.toThrow(
      'Invalid FEN for engine evaluation.',
    );
    await expect(
      engine.evaluate({ fen: START_FEN, depth: 4, signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });

    expect(factory).not.toHaveBeenCalled();
    expect(worker.messages).toEqual([]);
  });

  it('rejects active and queued jobs on worker error and can recover with a new worker', async () => {
    const firstWorker = new FakeWorker();
    const secondWorker = new FakeWorker();
    const workers = [firstWorker, secondWorker];
    const factory = vi.fn(() => workers.shift() ?? new FakeWorker());
    const engine = new StockfishEngine({ createWorker: factory });

    const first = engine.evaluate({ fen: START_FEN, depth: 4 });
    const second = engine.evaluate({ fen: AFTER_E4_FEN, depth: 4 });
    firstWorker.emit('uciok');
    firstWorker.fail();

    await expect(first).rejects.toThrow('Stockfish worker failed to load.');
    await expect(second).rejects.toThrow('Stockfish worker failed to load.');
    expect(firstWorker.terminated).toBe(true);

    const retry = engine.evaluate({ fen: START_FEN, depth: 4 });
    expect(factory).toHaveBeenCalledTimes(2);
    secondWorker.emit('uciok');
    secondWorker.emit('info depth 4 score cp 0 pv e2e4');
    secondWorker.emit('bestmove e2e4');
    await expect(retry).resolves.toMatchObject({ bestMove: 'e2e4' });
  });

  it('rejects queued jobs if the worker errors during initialization', async () => {
    const { worker, engine } = setup();
    const promise = engine.evaluate({ fen: START_FEN, depth: 4 });
    worker.fail();
    await expect(promise).rejects.toThrow('Stockfish worker failed to load.');
    expect(worker.terminated).toBe(true);
  });

  it('cleans up when worker construction throws synchronously', async () => {
    const workingWorker = new FakeWorker();
    let attempts = 0;
    const factory = vi.fn(() => {
      attempts += 1;
      if (attempts === 1) throw new Error('worker blocked');
      return workingWorker;
    });
    const engine = new StockfishEngine({ createWorker: factory });

    await expect(engine.evaluate({ fen: START_FEN, depth: 4 })).rejects.toThrow('worker blocked');

    const retry = engine.evaluate({ fen: AFTER_E4_FEN, depth: 4 });
    expect(factory).toHaveBeenCalledTimes(2);
    workingWorker.emit('uciok');
    expect(workingWorker.messages).toEqual(['uci', `position fen ${AFTER_E4_FEN}`, 'go depth 4']);
    workingWorker.emit('info depth 4 score cp 0 pv e2e4');
    workingWorker.emit('bestmove e2e4');
    await expect(retry).resolves.toMatchObject({ bestMove: 'e2e4' });
  });

  it('rejects and terminates when sending a command throws synchronously', async () => {
    const brokenWorker = new FakeWorker();
    const originalPost = brokenWorker.postMessage.bind(brokenWorker);
    brokenWorker.postMessage = (message: string) => {
      if (message.startsWith('go ')) throw new Error('go failed');
      originalPost(message);
    };
    const workingWorker = new FakeWorker();
    let attempts = 0;
    const factory = vi.fn(() => {
      attempts += 1;
      return attempts === 1 ? brokenWorker : workingWorker;
    });
    const engine = new StockfishEngine({ createWorker: factory });

    const first = engine.evaluate({ fen: START_FEN, depth: 4 });
    brokenWorker.emit('uciok');
    await expect(first).rejects.toThrow('go failed');
    expect(brokenWorker.terminated).toBe(true);

    const retry = engine.evaluate({ fen: START_FEN, depth: 4 });
    workingWorker.emit('uciok');
    workingWorker.emit('info depth 4 score cp 0 pv e2e4');
    workingWorker.emit('bestmove e2e4');
    await expect(retry).resolves.toMatchObject({ bestMove: 'e2e4' });
  });

  it('disposes the worker and rejects active and queued evaluations', async () => {
    const { worker, engine } = setup();
    const first = engine.evaluate({ fen: START_FEN, depth: 4 });
    const second = engine.evaluate({ fen: AFTER_E4_FEN, depth: 4 });
    worker.emit('uciok');

    engine.dispose();
    engine.dispose();

    await expect(first).rejects.toThrow('Engine has been disposed.');
    await expect(second).rejects.toThrow('Engine has been disposed.');
    expect(worker.terminated).toBe(true);
    await expect(engine.evaluate({ fen: START_FEN, depth: 4 })).rejects.toThrow(
      'Engine has been disposed.',
    );
  });
});

describe('createBrowserEngineWorker', () => {
  it('creates a Worker for the default and custom engine URLs', () => {
    const created: string[] = [];
    class StubWorker {
      onmessage: ((event: MessageEvent) => void) | null = null;
      onerror: ((event: ErrorEvent) => void) | null = null;
      constructor(url: string) {
        created.push(url);
      }
      postMessage(): void {}
      terminate(): void {}
    }
    vi.stubGlobal('Worker', StubWorker);

    try {
      const defaultWorker = createBrowserEngineWorker();
      expect(created).toEqual([DEFAULT_ENGINE_URL]);
      expect(defaultWorker).toBeInstanceOf(StubWorker);

      createBrowserEngineWorker('/custom-engine.js');
      expect(created).toEqual([DEFAULT_ENGINE_URL, '/custom-engine.js']);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
