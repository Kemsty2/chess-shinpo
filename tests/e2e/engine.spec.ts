import { expect, test } from '@playwright/test';

test('Stockfish WASM engine evaluates the starting position', async ({ page }) => {
  await page.goto('/');

  const result = await page.evaluate(async () => {
    return await new Promise<{ bestMove: string | null; scoreLine: string | null }>(
      (resolve, reject) => {
        const worker = new Worker('/engine/stockfish-19-lite-single.js');
        const timeout = window.setTimeout(() => {
          worker.terminate();
          reject(new Error('Engine timed out'));
        }, 30_000);
        let scoreLine: string | null = null;
        let started = false;

        const finish = (value: { bestMove: string | null; scoreLine: string | null }) => {
          window.clearTimeout(timeout);
          worker.terminate();
          resolve(value);
        };

        worker.onerror = () => {
          window.clearTimeout(timeout);
          worker.terminate();
          reject(new Error('Engine worker failed'));
        };

        worker.onmessage = (event: MessageEvent<unknown>) => {
          const raw = typeof event.data === 'string' ? event.data : String(event.data);
          for (const line of raw.split(/\r?\n/)) {
            const trimmed = line.trim();
            if (!started && trimmed === 'uciok') {
              started = true;
              worker.postMessage('position startpos');
              worker.postMessage('go depth 6');
            } else if (started && trimmed.startsWith('info ') && trimmed.includes(' score ')) {
              scoreLine = trimmed;
            } else if (started && trimmed.startsWith('bestmove ')) {
              finish({ bestMove: trimmed.split(/\s+/)[1] ?? null, scoreLine });
              return;
            }
          }
        };

        worker.postMessage('uci');
      },
    );
  });

  expect(result.bestMove).toMatch(/^[a-h][1-8][a-h][1-8][qrbn]?$/);
  expect(result.scoreLine).toMatch(/score (cp|mate) -?\d+/);
});
