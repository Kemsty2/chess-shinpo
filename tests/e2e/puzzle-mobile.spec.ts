import { expect, test, type Page } from '@playwright/test';
import { expectReadableBoardSquares } from './boardSize';

test.use({ serviceWorkers: 'block' });

const PUZZLE = {
  id: 'e2e-mobile:9',
  gameId: 'e2e-mobile',
  ply: 9,
  moveNumber: 5,
  sideToMove: 'w',
  fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  bestMove: 'd2d4',
  bestMoveSan: 'd4',
  bestLine: ['d2d4', 'd7d5'],
  playedMove: 'c2c4',
  playedMoveSan: 'c4',
  classification: 'blunder',
  tags: ['missed_capture'],
  themes: ['missed_capture'],
  theme: 'missed_capture',
  winPercentDrop: 42,
  cpLoss: 440,
  repetitions: 0,
  intervalDays: 0,
  easeFactor: 2.5,
  lapses: 0,
  dueAt: 1000,
  lastReviewedAt: null,
  lastResult: null,
  timesSolved: 0,
  timesFailed: 0,
  createdAt: 1000,
  updatedAt: 1000,
};

interface TrainerMetrics {
  actionsPosition: string;
  boardActionsOverlap: boolean;
  coveredSquares: number;
  board: { top: number; bottom: number } | null;
  actions: { top: number; bottom: number } | null;
  nav: { top: number; bottom: number } | null;
}

async function putPuzzle(page: Page): Promise<void> {
  await page.evaluate(async (puzzle) => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('chess-shinpo');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction('puzzles', 'readwrite');
        tx.objectStore('puzzles').put(puzzle);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
    });
  }, PUZZLE);
}

async function seedDuePuzzle(page: Page): Promise<void> {
  await page.goto('/puzzles');
  await expect(page.getByRole('heading', { name: 'Your puzzles' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'No puzzles yet' })).toBeVisible();
  await putPuzzle(page);
}

async function measureTrainer(page: Page): Promise<TrainerMetrics> {
  return page.evaluate(() => {
    const trainer = document.querySelector('section[aria-label="Puzzle trainer"]');
    const board = trainer?.querySelector('[aria-label^="Puzzle board"]');
    const actions = trainer?.querySelector('[aria-label="Puzzle actions"]');
    const nav = document.querySelector('nav[aria-label="Primary mobile"]');
    const header = document.querySelector('header');

    const toBox = (element: Element | null | undefined) => {
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      return { top: Math.round(rect.top), bottom: Math.round(rect.bottom) };
    };
    const boardRect = board?.getBoundingClientRect();
    const actionsRect = actions?.getBoundingClientRect();
    const boardActionsOverlap = Boolean(
      boardRect &&
      actionsRect &&
      boardRect.left < actionsRect.right &&
      boardRect.right > actionsRect.left &&
      boardRect.top < actionsRect.bottom &&
      boardRect.bottom > actionsRect.top,
    );

    let coveredSquares = 0;
    if (board) {
      for (const square of board.querySelectorAll('[data-square]')) {
        const rect = square.getBoundingClientRect();
        const top = document.elementFromPoint(
          rect.left + rect.width / 2,
          rect.top + rect.height / 2,
        );
        if (top && (actions?.contains(top) || nav?.contains(top) || header?.contains(top))) {
          coveredSquares += 1;
        }
      }
    }

    return {
      actionsPosition: actions ? getComputedStyle(actions).position : '',
      boardActionsOverlap,
      coveredSquares,
      board: toBox(board),
      actions: toBox(actions),
      nav: toBox(nav),
    };
  });
}

test('keeps the mobile puzzle trainer board clear of fixed controls', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await seedDuePuzzle(page);

  await page.goto('/puzzles/play');
  await expect(page.getByRole('button', { name: 'Show solution' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Puzzle board' })).toBeVisible();

  const initial = await measureTrainer(page);
  expect(initial.actionsPosition).not.toBe('fixed');
  expect(initial.boardActionsOverlap).toBe(false);
  expect(initial.coveredSquares).toBe(0);

  // Click without Playwright's auto-scroll so the assertion measures the
  // layout's own behavior when feedback appears below the board.
  await page.evaluate(() => {
    const showSolution = Array.from(document.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Show solution',
    );
    showSolution?.click();
  });
  const nextButton = page.getByRole('button', { name: /^(Next puzzle|See results)$/ });
  await expect(nextButton).toBeVisible();
  await expect(nextButton).toBeEnabled();
  const revealed = await measureTrainer(page);
  expect(revealed.boardActionsOverlap).toBe(false);
  expect(revealed.coveredSquares).toBe(0);
  expect(revealed.board?.top).toBe(initial.board?.top);

  await putPuzzle(page);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Show solution' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Puzzle board' })).toBeVisible();

  const narrow = await measureTrainer(page);
  expect(narrow.actionsPosition).not.toBe('fixed');
  expect(narrow.boardActionsOverlap).toBe(false);
  await expectReadableBoardSquares(page);

  await page.evaluate(() => {
    document
      .querySelector('section[aria-label="Puzzle trainer"] [aria-label^="Puzzle board"]')
      ?.scrollIntoView({ block: 'center', behavior: 'instant' });
  });
  const narrowScrolled = await measureTrainer(page);
  expect(narrowScrolled.coveredSquares).toBe(0);

  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(hasHorizontalOverflow).toBe(false);
});
