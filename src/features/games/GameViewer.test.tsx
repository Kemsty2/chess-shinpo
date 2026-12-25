import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { GameEntity } from '../../db/database';
import { GAME_DRAW, GAME_LOSS, USERNAME, makeRecord } from '../../test/fixtures/chesscom';
import { mapChesscomGame } from '../import/gameMapper';
import { GameViewer } from './GameViewer';

function gameFrom(record: Parameters<typeof mapChesscomGame>[0]): GameEntity {
  const mapped = mapChesscomGame(record, USERNAME, 1000);
  if (!mapped) throw new Error('fixture did not map');
  return mapped;
}

function renderViewer(game: GameEntity, entry = '/games/test') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/games/:gameId" element={<GameViewer game={game} />} />
        <Route path="/games" element={<div>Games list marker</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('GameViewer', () => {
  it('renders game info, players, board and move navigation', async () => {
    const user = userEvent.setup();
    const game = gameFrom(GAME_LOSS);
    renderViewer(game);

    expect(screen.getByRole('heading', { name: 'alexmorgan vs. danielk' })).toBeInTheDocument();
    expect(screen.getByText('Loss')).toBeInTheDocument();
    expect(screen.getByText('Italian Game Giuoco Piano')).toBeInTheDocument();
    expect(screen.getByText('You')).toBeInTheDocument();
    expect(screen.getAllByText(/alexmorgan/).length).toBeGreaterThan(1);
    expect(screen.getByText('danielk')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Chess board at Starting position' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Starting position')).toBeInTheDocument();
    expect(screen.getByText('11 moves · 22 plies')).toBeInTheDocument();
    expect(screen.getByText('0-1')).toBeInTheDocument();
    expect(screen.getByText('C50')).toBeInTheDocument();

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

  it('orients the board for a black player and shows win metadata', () => {
    const game = gameFrom(GAME_DRAW);
    const { container } = renderViewer(game);

    expect(screen.getByRole('heading', { name: 'marco vs. alexmorgan' })).toBeInTheDocument();
    expect(screen.getByText('Draw')).toBeInTheDocument();
    expect(screen.getByText('1/2-1/2')).toBeInTheDocument();
    expect(screen.getByText('You played')).toBeInTheDocument();
    const grid = container.querySelector('[role="img"] > div');
    expect(grid?.firstElementChild?.getAttribute('data-square')).toBe('h1');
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

  it('scrolls the active move into view when supported', () => {
    const original = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
    const scrollIntoView = vi.fn();
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      writable: true,
      value: scrollIntoView,
    });
    try {
      renderViewer(gameFrom(GAME_LOSS));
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

  it('renders a game with no moves', () => {
    const game = gameFrom(makeRecord({ uuid: 'empty-game', pgn: '[Result "*"]\n\n*' }));
    renderViewer(game);
    expect(screen.getByText('No moves in this game.')).toBeInTheDocument();
    expect(screen.getByText('0 moves · 0 plies')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play moves' })).toBeDisabled();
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
});
