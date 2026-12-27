import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { downloadTextFile } from '../../lib/download';
import type { AnalysisEntity, GameEntity, MoveEvalEntity } from '../../db/database';
import { USERNAME, GAME_DRAW, GAME_LOSS, makeRecord } from '../../test/fixtures/chesscom';
import type { AnalyzeGameOptions } from '../analysis/analyzeGame';
import type { EngineClient } from '../analysis/types';
import { mapChesscomGame } from '../import/gameMapper';
import { parsePgn } from './pgn';
import { GameViewer, type GameViewerProps } from './GameViewer';

vi.mock('../../lib/download', () => ({
  downloadBlob: vi.fn(),
  downloadTextFile: vi.fn(),
}));

const downloadTextFileMock = vi.mocked(downloadTextFile);

function gameFrom(record: Parameters<typeof mapChesscomGame>[0]): GameEntity {
  const mapped = mapChesscomGame(record, USERNAME, 1000);
  if (!mapped) throw new Error('fixture did not map');
  return mapped;
}

function renderViewer(
  game: GameEntity,
  entry = '/games/test',
  props: Partial<Omit<GameViewerProps, 'game'>> = {},
) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/games/:gameId" element={<GameViewer game={game} {...props} />} />
        <Route path="/games" element={<div>Games list marker</div>} />
        <Route path="/puzzles" element={<div>Practice marker</div>} />
        <Route path="/puzzles/play" element={<div>Practice marker</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

function analyzedGame(game: GameEntity, allBest = false) {
  const parsed = parsePgn(game.pgn);
  const moveEvals: MoveEvalEntity[] = parsed.moves.map((parsedMove) => {
    if (!allBest && parsedMove.ply === 9) {
      return {
        gameId: game.id,
        ply: parsedMove.ply,
        moveNumber: parsedMove.moveNumber,
        color: parsedMove.color,
        san: parsedMove.san,
        uci: parsedMove.uci,
        from: parsedMove.from,
        to: parsedMove.to,
        fenBefore: parsedMove.fenBefore,
        fenAfter: parsedMove.fenAfter,
        evalBefore: { type: 'cp', value: 40 },
        evalAfter: { type: 'cp', value: 400 },
        bestMove: 'd2d4',
        bestMoveSan: 'd4',
        bestLine: ['d2d4', 'd7d5'],
        playedBest: false,
        moverWinPercentBefore: 52,
        moverWinPercentAfter: 10,
        winPercentDrop: 42,
        cpLoss: 440,
        classification: 'blunder',
        tags: ['missed_capture'],
        depth: 12,
      };
    }
    return {
      gameId: game.id,
      ply: parsedMove.ply,
      moveNumber: parsedMove.moveNumber,
      color: parsedMove.color,
      san: parsedMove.san,
      uci: parsedMove.uci,
      from: parsedMove.from,
      to: parsedMove.to,
      fenBefore: parsedMove.fenBefore,
      fenAfter: parsedMove.fenAfter,
      evalBefore: { type: 'cp', value: 20 },
      evalAfter: { type: 'cp', value: -20 },
      bestMove: parsedMove.uci,
      bestMoveSan: parsedMove.san,
      bestLine: [parsedMove.uci],
      playedBest: true,
      moverWinPercentBefore: 52,
      moverWinPercentAfter: 52,
      winPercentDrop: 0,
      cpLoss: 0,
      classification: 'best',
      tags: [],
      depth: 12,
    };
  });
  const analysis: AnalysisEntity = {
    gameId: game.id,
    depth: 12,
    thresholds: { excellent: 2, inaccuracy: 10, mistake: 20, miss: 25, blunder: 30 },
    status: 'done',
    totalMoves: parsed.moves.length,
    analyzedMoves: parsed.moves.length,
    accuracy: 82.4,
    averageCpLoss: 20,
    counts: allBest
      ? {
          brilliant: 0,
          great: 0,
          tricky: 0,
          best: parsed.moves.length,
          excellent: 0,
          good: 0,
          book: 0,
          inaccuracy: 0,
          mistake: 0,
          miss: 0,
          blunder: 0,
        }
      : {
          brilliant: 0,
          great: 0,
          tricky: 0,
          best: Math.max(0, parsed.moves.length - 1),
          excellent: 0,
          good: 0,
          book: 0,
          inaccuracy: 0,
          mistake: 0,
          miss: 0,
          blunder: 1,
        },
    error: null,
    createdAt: 1000,
    updatedAt: 2000,
    completedAt: 2000,
  };
  return { analysis, moveEvals };
}

describe('GameViewer', () => {
  it('renders game info, players, board and move navigation', async () => {
    const user = userEvent.setup();
    const game = gameFrom(GAME_LOSS);
    renderViewer(game);

    expect(screen.getByRole('heading', { name: 'alexmorgan vs. danielk' })).toBeInTheDocument();
    expect(screen.getByText('Loss')).toBeInTheDocument();
    expect(screen.getAllByText('Italian Game Giuoco Piano').length).toBeGreaterThan(0);
    expect(screen.getByText('You')).toBeInTheDocument();
    expect(screen.getAllByText(/alexmorgan/).length).toBeGreaterThan(1);
    expect(screen.getByText('danielk')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Chess board at Starting position' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Starting position')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Analyze game' })).toBeInTheDocument();
    expect(screen.getByText('0-1')).toBeInTheDocument();
    expect(screen.getByText('C50')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Moves' }));
    expect(screen.getByText('11 moves · 22 plies')).toBeInTheDocument();

    const first = screen.getByRole('button', { name: 'First move' });
    const prev = screen.getByRole('button', { name: 'Previous move' });
    const next = screen.getByRole('button', { name: 'Next move' });
    const last = screen.getByRole('button', { name: 'Last move' });
    expect(first).toBeDisabled();
    expect(prev).toBeDisabled();
    expect(next).toBeEnabled();
    expect(last).toBeEnabled();

    await user.click(next);
    expect(screen.getByRole('img', { name: 'Chess board at 1. e4' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'e4' })).toHaveAttribute('aria-current', 'step');
    expect(screen.getByRole('button', { name: 'Previous move' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Bxf7+' }));
    expect(screen.getByRole('img', { name: 'Chess board at 5. Bxf7+' })).toBeInTheDocument();

    await user.click(first);
    expect(
      screen.getByRole('img', { name: 'Chess board at Starting position' }),
    ).toBeInTheDocument();

    await user.click(last);
    expect(screen.getByRole('img', { name: 'Chess board at 11... Qd6' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next move' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Last move' })).toBeDisabled();

    await user.click(prev);
    expect(screen.getByRole('img', { name: 'Chess board at 11. O-O' })).toBeInTheDocument();
  });

  it('exports the displayed position as FEN for the current ply', async () => {
    downloadTextFileMock.mockReset();
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    const game = gameFrom(GAME_LOSS);
    const parsed = parsePgn(game.pgn);
    const firstMoveFen = parsed.moves[0]?.fenAfter;
    const pgnFile = game.pgn.endsWith('\n') ? game.pgn : `${game.pgn}\n`;
    try {
      renderViewer(game);

      expect(screen.getByRole('group', { name: 'Export game' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Export/ }));
      expect(screen.getByRole('button', { name: 'Download PNG' })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Download FEN' }));
      expect(downloadTextFileMock).toHaveBeenLastCalledWith(
        'alexmorgan-vs-danielk-start.fen',
        `${parsed.startFen}\n`,
        'text/plain;charset=utf-8',
      );

      fireEvent.click(screen.getByRole('button', { name: 'Copy PGN' }));
      await waitFor(() => expect(writeText).toHaveBeenCalledWith(game.pgn));
      expect(await screen.findByText('PGN copied to clipboard.')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Download PGN' }));
      expect(downloadTextFileMock).toHaveBeenLastCalledWith(
        'alexmorgan-vs-danielk.pgn',
        pgnFile,
        'text/plain;charset=utf-8',
      );

      fireEvent.click(screen.getByRole('button', { name: 'Next move' }));
      fireEvent.click(screen.getByRole('button', { name: 'Copy FEN' }));
      await waitFor(() => expect(writeText).toHaveBeenCalledWith(firstMoveFen));
      expect(await screen.findByText('FEN copied to clipboard.')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Download FEN' }));
      expect(downloadTextFileMock).toHaveBeenLastCalledWith(
        'alexmorgan-vs-danielk-move-1.fen',
        `${firstMoveFen}\n`,
        'text/plain;charset=utf-8',
      );
    } finally {
      delete (navigator as { clipboard?: unknown }).clipboard;
    }
  });

  it('links the displayed position to live analysis', async () => {
    const user = userEvent.setup();
    const game = gameFrom(GAME_LOSS);
    const parsed = parsePgn(game.pgn);
    renderViewer(game);
    const link = screen.getByRole('link', { name: 'Live analysis' });
    const readParams = () => new URLSearchParams(link.getAttribute('href')?.split('?')[1] ?? '');

    expect(link.getAttribute('href')).toMatch(/^\/analysis\?/);
    expect(readParams().get('fen')).toBe(parsed.startFen);
    expect(readParams().get('orientation')).toBe(game.userColor === 'black' ? 'black' : 'white');
    expect(readParams().get('from')).toBe('game');
    expect(readParams().get('gameId')).toBe(game.id);

    await user.click(screen.getByRole('button', { name: 'Next move' }));
    expect(readParams().get('fen')).toBe(parsed.moves[0]?.fenAfter);
  });

  it('orients the board for a black player and shows win metadata', () => {
    const game = gameFrom(GAME_DRAW);
    const { container } = renderViewer(game);

    expect(screen.getByRole('heading', { name: 'marco vs. alexmorgan' })).toBeInTheDocument();
    expect(screen.getByText('Draw')).toBeInTheDocument();
    expect(screen.getByText('1/2-1/2')).toBeInTheDocument();
    expect(screen.getByText('You played')).toBeInTheDocument();
    const grid = container.querySelector('[role="img"][aria-label^="Chess board"] > div');
    expect(grid?.firstElementChild?.getAttribute('data-square')).toBe('h1');
  });

  it('shows the correct source for Lichess and PGN games', () => {
    const base = gameFrom(GAME_LOSS);
    const first = renderViewer({ ...base, source: 'lichess' });
    expect(screen.getByText('Lichess')).toBeInTheDocument();
    first.unmount();

    renderViewer({ ...base, source: 'pgn' });
    expect(screen.getByText('PGN import')).toBeInTheDocument();
  });

  it('navigates with keyboard shortcuts', () => {
    const game = gameFrom(GAME_LOSS);
    renderViewer(game);
    const viewer = screen.getByRole('group', { name: 'Game viewer: alexmorgan vs. danielk' });

    fireEvent.keyDown(viewer, { key: 'ArrowRight' });
    expect(screen.getByText('1. e4')).toBeInTheDocument();

    fireEvent.keyDown(viewer, { key: 'End' });
    expect(screen.getByText('11... Qd6')).toBeInTheDocument();

    fireEvent.keyDown(viewer, { key: 'Home' });
    expect(screen.getByText('Starting position')).toBeInTheDocument();

    fireEvent.keyDown(viewer, { key: 'ArrowLeft' });
    expect(screen.getByText('Starting position')).toBeInTheDocument();

    fireEvent.keyDown(viewer, { key: 'ArrowRight' });
    fireEvent.keyDown(viewer, { key: 'ArrowLeft' });
    expect(screen.getByText('Starting position')).toBeInTheDocument();

    fireEvent.keyDown(viewer, { key: 'a' });
    expect(screen.getByText('Starting position')).toBeInTheDocument();
  });

  it('autoplays through the game and restarts from the end', () => {
    vi.useFakeTimers();
    try {
      const game = gameFrom(GAME_LOSS);
      renderViewer(game);

      fireEvent.click(screen.getByRole('button', { name: 'Play moves' }));
      expect(screen.getByRole('button', { name: 'Pause moves' })).toBeInTheDocument();

      for (let i = 0; i < 22; i += 1) {
        act(() => {
          vi.advanceTimersByTime(700);
        });
      }

      expect(screen.getByRole('button', { name: 'Play moves' })).toBeInTheDocument();
      expect(screen.getByText('11... Qd6')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Play moves' }));
      expect(screen.getByText('Starting position')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Pause moves' })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Pause moves' }));
      expect(screen.getByRole('button', { name: 'Play moves' })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('scrolls the active move into view when supported', async () => {
    const original = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
    const scrollIntoView = vi.fn();
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      writable: true,
      value: scrollIntoView,
    });
    try {
      const user = userEvent.setup();
      renderViewer(gameFrom(GAME_LOSS));
      await user.click(screen.getByRole('button', { name: 'Moves' }));
      fireEvent.click(screen.getByRole('button', { name: 'Next move' }));
      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
    } finally {
      if (original) {
        Object.defineProperty(Element.prototype, 'scrollIntoView', original);
      } else {
        delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
      }
    }
  });

  it('renders a game with no moves', async () => {
    const user = userEvent.setup();
    const game = gameFrom(makeRecord({ uuid: 'empty-game', pgn: '[Result "*"]\n\n*' }));
    renderViewer(game);
    expect(screen.getByRole('button', { name: 'Play moves' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Moves' }));
    expect(screen.getByText('No moves in this game.')).toBeInTheDocument();
    expect(screen.getByText('0 moves · 0 plies')).toBeInTheDocument();
  });

  it('shows an error state for an unreadable PGN and goes back to games', async () => {
    const user = userEvent.setup();
    const game = gameFrom(makeRecord({ uuid: 'broken-game', pgn: '1. e4 e5 2. Ke3' }));
    renderViewer(game, '/games/broken-game');

    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load this game");
    await user.click(screen.getByRole('button', { name: 'Back to games' }));
    expect(screen.getByText('Games list marker')).toBeInTheDocument();
  });

  it('navigates back from the viewer header', async () => {
    const user = userEvent.setup();
    renderViewer(gameFrom(GAME_LOSS));
    await user.click(screen.getByRole('button', { name: 'Back to games' }));
    expect(screen.getByText('Games list marker')).toBeInTheDocument();
  });

  it('shows stored analysis, mistake arrows and best-line preview', async () => {
    const user = userEvent.setup();
    const game = gameFrom(GAME_LOSS);
    const { analysis, moveEvals } = analyzedGame(game);
    const { container } = renderViewer(game, '/games/test', { analysis, moveEvals });

    expect(screen.getByText('Analyzed · depth 12')).toBeInTheDocument();
    expect(screen.getByText('82.9%')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Evaluation chart across 22 plies' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Your key mistakes' })).toBeInTheDocument();
    expect(screen.getByText('5. Bxf7+??')).toBeInTheDocument();
    expect(screen.queryByText('11 moves · 22 plies')).not.toBeInTheDocument();
    expect(container.querySelector('[data-classification-icon]')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Show on board' }));
    expect(screen.getByRole('img', { name: 'Chess board at 5. Bxf7+' })).toBeInTheDocument();
    expect(container.querySelector('[data-arrow="d2-d4"]')).toHaveAttribute('data-tone', 'best');
    expect(container.querySelector('[data-arrow="c4-f7"]')).toHaveAttribute('data-tone', 'mistake');
    expect(
      container.querySelector('[data-square="f7"] [data-classification-icon="blunder"]'),
    ).toHaveTextContent('??');
    expect(screen.getByRole('group', { name: 'Best line' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'd4' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'd5' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'd5' }));
    expect(
      screen.getByRole('img', { name: 'Chess board at Best line · 5... d5' }),
    ).toBeInTheDocument();
    expect(container.querySelector('[data-classification-icon]')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Back to game' }));
    expect(screen.getByRole('img', { name: 'Chess board at 5. Bxf7+' })).toBeInTheDocument();
    expect(
      container.querySelector('[data-square="f7"] [data-classification-icon="blunder"]'),
    ).not.toBeNull();

    await user.click(screen.getByRole('button', { name: 'Mistakes · 1' }));
    expect(screen.getByText('1 move to review')).toBeInTheDocument();
    expect(screen.getByText('5. Bxf7+??')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Moves' }));
    expect(screen.getByText('11 moves · 22 plies')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Move navigation' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bxf7+' }).textContent).toContain('??');
    expect(screen.getByRole('button', { name: 'Bxf7+' })).toHaveAccessibleDescription('Blunder');
    expect(screen.getByRole('button', { name: 'e4' }).textContent).toContain('★');
    expect(screen.getByRole('button', { name: 'e4' })).toHaveAccessibleDescription('Best');
  });

  it('offers AI puzzle generation only once the game analysis is complete', () => {
    const game = gameFrom(GAME_LOSS);
    const { analysis, moveEvals } = analyzedGame(game);
    const analyzed = renderViewer(game, '/games/test', { analysis, moveEvals });
    expect(screen.getByRole('heading', { name: 'AI puzzles from this game' })).toBeInTheDocument();
    analyzed.unmount();

    renderViewer(game, '/games/test');
    expect(
      screen.queryByRole('heading', { name: 'AI puzzles from this game' }),
    ).not.toBeInTheDocument();
  });

  it('filters mistakes, marks, arrows and stats to the user moves only', async () => {
    const user = userEvent.setup();
    const game = gameFrom(GAME_LOSS);
    const { analysis, moveEvals } = analyzedGame(game, true);
    const withOpponentBlunder = moveEvals.map((entry) =>
      entry.ply === 2
        ? {
            ...entry,
            classification: 'blunder' as const,
            playedBest: false,
            winPercentDrop: 45,
            cpLoss: 450,
            bestMove: 'g8f6',
            bestMoveSan: 'Nf6',
            bestLine: ['g8f6'],
            tags: ['allowed_capture' as const],
          }
        : entry,
    );
    const { container } = renderViewer(game, '/games/test', {
      analysis,
      moveEvals: withOpponentBlunder,
    });

    expect(screen.getByText('Clean game — 0 mistakes')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Mistakes ·/ })).not.toBeInTheDocument();
    const summary = screen.getByLabelText('Your analysis summary');
    expect(within(summary).getByText('100.0%')).toBeInTheDocument();
    expect(within(summary).getAllByText('0')).toHaveLength(2);
    expect(container.querySelector('[data-mistake-ply="2"]')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Next move' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next move' }));
    expect(screen.getByRole('img', { name: 'Chess board at 1... e5' })).toBeInTheDocument();
    expect(container.querySelector('[data-arrow="g8-f6"]')).toHaveAttribute('data-tone', 'best');
    expect(container.querySelector('[data-arrow="e7-e5"]')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Moves' }));
    expect(screen.getByRole('button', { name: 'e5' }).textContent).not.toContain('??');
    expect(screen.getByRole('button', { name: 'e4' }).textContent).toContain('★');

    await user.click(screen.getByRole('button', { name: 'Mistakes' }));
    expect(screen.getByText('Your mistakes')).toBeInTheDocument();
    expect(screen.queryByText('1... e5??')).not.toBeInTheDocument();
  });

  it('shows clean-game states in the review and mistakes tabs', async () => {
    const user = userEvent.setup();
    const game = gameFrom(GAME_LOSS);
    const { analysis, moveEvals } = analyzedGame(game, true);
    renderViewer(game, '/games/test', { analysis, moveEvals });

    expect(screen.getByText('Clean game — 0 mistakes')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Review moves' }));
    expect(screen.getByText('11 moves · 22 plies')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mistakes' }));
    expect(screen.getByText('Clean game — 0 mistakes')).toBeInTheDocument();
    expect(
      screen.getByText(
        'None of your moves were flagged as inaccuracies, mistakes, misses, or blunders at this depth.',
      ),
    ).toBeInTheDocument();

    const unanalyzed = gameFrom(GAME_DRAW);
    renderViewer(unanalyzed, '/games/test');
    await user.click(screen.getAllByRole('button', { name: 'Mistakes' }).at(-1)!);
    expect(screen.getByText('No mistakes to show yet')).toBeInTheDocument();
  });

  it('links a completed analysis with mistakes to practice and another game', async () => {
    const user = userEvent.setup();
    const game = gameFrom(GAME_LOSS);
    const { analysis, moveEvals } = analyzedGame(game);

    const first = renderViewer(game, '/games/test', { analysis, moveEvals });
    expect(
      screen.getByRole('heading', { name: 'Turn these mistakes into practice' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Practice these mistakes' }));
    expect(screen.getByText('Practice marker')).toBeInTheDocument();
    first.unmount();

    renderViewer(game, '/games/test', { analysis, moveEvals });
    await user.click(screen.getByRole('button', { name: 'Analyze another game' }));
    expect(screen.getByText('Games list marker')).toBeInTheDocument();
  });

  it('auto-starts quick analysis from a next-step link', async () => {
    const game = gameFrom(GAME_LOSS);
    let captured: AnalyzeGameOptions | undefined;
    const engine: EngineClient = { evaluate: vi.fn(), dispose: vi.fn() };
    const runAnalysis = vi.fn((options: AnalyzeGameOptions) => {
      captured = options;
      return new Promise<never>((_resolve, reject) => {
        options.signal?.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        });
      });
    }) as unknown as GameViewerProps['runAnalysis'];

    renderViewer(game, '/games/test', {
      createEngine: () => engine,
      runAnalysis,
      autoAnalyzeDepth: 12,
    });

    expect(await screen.findByText('Analyzing game…')).toBeInTheDocument();
    expect(runAnalysis).toHaveBeenCalledTimes(1);
    expect(captured).toMatchObject({ gameId: game.id, depth: 12, engine });
  });

  it('resumes a failed analysis from a quick-analysis deep link without looping', async () => {
    const game = gameFrom(GAME_LOSS);
    const { analysis, moveEvals } = analyzedGame(game);
    const failed = { ...analysis, status: 'failed' as const, depth: 18, error: 'engine stopped' };
    let captured: AnalyzeGameOptions | undefined;
    const engine: EngineClient = { evaluate: vi.fn(), dispose: vi.fn() };
    const runAnalysis = vi.fn((options: AnalyzeGameOptions) => {
      captured = options;
      return new Promise<never>((_resolve, reject) => {
        options.signal?.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        });
      });
    }) as unknown as GameViewerProps['runAnalysis'];

    const view = renderViewer(game, '/games/test', {
      analysis: failed,
      moveEvals,
      createEngine: () => engine,
      runAnalysis,
      autoAnalyzeDepth: 12,
    });

    expect(await screen.findByText('Analyzing game…')).toBeInTheDocument();
    expect(runAnalysis).toHaveBeenCalledTimes(1);
    expect(captured).toMatchObject({ gameId: game.id, depth: 18, engine });

    // A live query updating the stored failed row must not restart the run.
    view.rerender(
      <MemoryRouter initialEntries={['/games/test']}>
        <Routes>
          <Route
            path="/games/:gameId"
            element={
              <GameViewer
                game={game}
                analysis={{ ...failed, updatedAt: failed.updatedAt + 1 }}
                moveEvals={moveEvals}
                createEngine={() => engine}
                runAnalysis={runAnalysis}
                autoAnalyzeDepth={12}
              />
            }
          />
        </Routes>
      </MemoryRouter>,
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(runAnalysis).toHaveBeenCalledTimes(1);
  });

  it('resumes a cancelled analysis from a quick-analysis deep link', async () => {
    const game = gameFrom(GAME_LOSS);
    const { analysis, moveEvals } = analyzedGame(game);
    const cancelled = {
      ...analysis,
      status: 'cancelled' as const,
      analyzedMoves: 4,
      completedAt: null,
      depth: 12,
    };
    const engine: EngineClient = { evaluate: vi.fn(), dispose: vi.fn() };
    const runAnalysis = vi.fn(
      (options: AnalyzeGameOptions) =>
        new Promise<never>((_resolve, reject) => {
          options.signal?.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'));
          });
        }),
    ) as unknown as GameViewerProps['runAnalysis'];

    renderViewer(game, '/games/test', {
      analysis: cancelled,
      moveEvals,
      createEngine: () => engine,
      runAnalysis,
      autoAnalyzeDepth: 12,
    });

    expect(await screen.findByText('Analyzing game…')).toBeInTheDocument();
    expect(runAnalysis).toHaveBeenCalledTimes(1);
  });

  it('starts analysis at the chosen depth, streams progress and cancels', async () => {
    const user = userEvent.setup();
    const game = gameFrom(GAME_LOSS);
    let captured: AnalyzeGameOptions | undefined;
    const dispose = vi.fn();
    const engine: EngineClient = { evaluate: vi.fn(), dispose };
    const createEngine = vi.fn(() => engine);
    const runAnalysis = vi.fn(
      (options: AnalyzeGameOptions) =>
        new Promise<never>((_resolve, reject) => {
          captured = options;
          options.signal?.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'));
          });
        }),
    ) as unknown as GameViewerProps['runAnalysis'];

    renderViewer(game, '/games/test', { createEngine, runAnalysis });

    await user.click(screen.getByRole('button', { name: 'Deep · depth 18' }));
    await user.click(screen.getByRole('button', { name: /Analyze game/ }));

    expect(runAnalysis).toHaveBeenCalledTimes(1);
    expect(captured).toMatchObject({ gameId: game.id, depth: 18, engine });
    expect(screen.getByText('Analyzing game…')).toBeInTheDocument();
    expect(screen.getByText('Analyzing 0%')).toBeInTheDocument();

    act(() => {
      captured?.onProgress?.({
        gameId: game.id,
        completedMoves: 1,
        totalMoves: 22,
        ply: 1,
        classification: 'best',
      });
    });
    expect(screen.getByText('Analyzing move 1 of 22 at depth 18.')).toBeInTheDocument();
    expect(screen.getByText('Analyzing 5%')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel analysis' }));
    expect(captured?.signal?.aborted).toBe(true);
    expect(await screen.findByRole('button', { name: /Analyze game/ })).toBeInTheDocument();
    expect(screen.getByText('Not analyzed')).toBeInTheDocument();
  });
});
