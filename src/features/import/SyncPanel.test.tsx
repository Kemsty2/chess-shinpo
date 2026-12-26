import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProfileEntity } from '../../db/database';
import { ARCHIVE_DEC } from '../../test/fixtures/chesscom';
import { ChesscomApiError } from './chesscom';
import {
  SyncInterruptedError,
  syncChesscomGames,
  type SyncOptions,
  type SyncProgress,
  type SyncResult,
} from './sync';
import { SyncPanel } from './SyncPanel';

vi.mock('./sync', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./sync')>();
  return { ...actual, syncChesscomGames: vi.fn() };
});

const mockSync = vi.mocked(syncChesscomGames);

const PROFILE: ProfileEntity = {
  id: 'local',
  chesscomUsername: 'alexmorgan',
  lastSyncedAt: 1767225600000,
  updatedAt: 1,
};

function abortError(): Error {
  const error = new Error('The operation was aborted.');
  error.name = 'AbortError';
  return error;
}

function result(overrides: Partial<SyncResult> = {}): SyncResult {
  return {
    username: 'alexmorgan',
    monthsFetched: 2,
    monthsSkipped: 0,
    savedGames: 6,
    skippedGames: 2,
    totalGames: 6,
    ...overrides,
  };
}

beforeEach(() => {
  mockSync.mockReset();
});

describe('SyncPanel', () => {
  it('prefills the profile username and validates input before syncing', async () => {
    render(<SyncPanel profile={PROFILE} />);

    const input = screen.getByLabelText('Chess.com username');
    expect(input).toHaveValue('alexmorgan');
    expect(screen.getByText(/Last synced/)).toBeInTheDocument();
    expect(screen.getByText('Last 6 months')).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'a' } });
    expect(screen.queryByText(/Last synced/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sync games' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Enter a valid chess.com username (letters, numbers, _ or -).',
    );
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(mockSync).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: 'alexmorgan' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('disables sync when empty and hides the range picker behind More options', () => {
    render(<SyncPanel profile={null} />);
    const input = screen.getByLabelText('Chess.com username');
    expect(screen.getByRole('button', { name: 'Sync games' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'All' })).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: '   ' } });
    expect(screen.getByRole('button', { name: 'Sync games' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'More options' }));
    expect(screen.getByRole('button', { name: 'All' })).toBeInTheDocument();
    expect(screen.getByText(/6 months is usually enough/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '3 months' }));
    expect(screen.getByText('Last 3 months')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hide options' }));
    expect(screen.queryByRole('button', { name: 'All' })).not.toBeInTheDocument();
  });

  it('shows progress while syncing and a success summary when done', async () => {
    let onProgress: SyncOptions['onProgress'];
    let resolveSync: ((value: SyncResult) => void) | undefined;
    const onComplete = vi.fn();
    const onSyncingChange = vi.fn();
    mockSync.mockImplementation((options) => {
      onProgress = options.onProgress;
      return new Promise<SyncResult>((resolve) => {
        resolveSync = resolve;
      });
    });

    render(
      <SyncPanel profile={PROFILE} onComplete={onComplete} onSyncingChange={onSyncingChange} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'More options' }));
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sync games' }));

    expect(mockSync).toHaveBeenCalledWith(
      expect.objectContaining({
        username: 'alexmorgan',
        monthsBack: 'all',
        signal: expect.any(AbortSignal),
      }),
    );
    expect(onSyncingChange).toHaveBeenCalledWith(true);
    expect(screen.getByRole('button', { name: 'Syncing…' })).toBeDisabled();
    expect(screen.getByText('Preparing sync…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();

    act(() => {
      onProgress?.({
        stage: 'archives',
        completedMonths: 0,
        monthTotal: 0,
        savedGames: 0,
        skippedGames: 0,
      });
    });
    expect(screen.getByText('Fetching chess.com archives…')).toBeInTheDocument();

    act(() => {
      const progress: SyncProgress = {
        stage: 'fetching',
        completedMonths: 1,
        monthTotal: 2,
        savedGames: 1,
        skippedGames: 0,
        archiveUrl: ARCHIVE_DEC,
      };
      onProgress?.(progress);
    });
    expect(screen.getByText('Syncing 2026-12 · 1 of 2 months')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Sync progress' })).toHaveAttribute(
      'aria-valuenow',
      '50',
    );

    act(() => {
      onProgress?.({
        stage: 'done',
        completedMonths: 2,
        monthTotal: 2,
        savedGames: 6,
        skippedGames: 1,
      });
    });

    const finished = result();
    await act(async () => {
      resolveSync?.(finished);
    });

    expect(
      await screen.findByText('Sync complete — 6 games from 2 months. Library: 6 games.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sync games' })).toBeEnabled();
    expect(screen.queryByText(/Preparing sync/)).not.toBeInTheDocument();
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onSyncingChange).toHaveBeenLastCalledWith(false);
  });

  it('offers Analyze latest game and library actions after a successful sync', async () => {
    mockSync.mockResolvedValueOnce(result());
    const onOpenGame = vi.fn();
    const onBrowseLibrary = vi.fn();
    render(
      <SyncPanel
        profile={PROFILE}
        latestGameId="game-loss-1"
        onOpenGame={onOpenGame}
        onBrowseLibrary={onBrowseLibrary}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Sync games' }));
    await screen.findByText('Sync complete — 6 games from 2 months. Library: 6 games.');

    fireEvent.click(screen.getByRole('button', { name: 'Analyze latest game' }));
    expect(onOpenGame).toHaveBeenCalledWith('game-loss-1');

    fireEvent.click(screen.getByRole('button', { name: 'View library' }));
    expect(onBrowseLibrary).toHaveBeenCalledTimes(1);
  });

  it('uses singular wording and handles an account with no games', async () => {
    mockSync.mockResolvedValueOnce(result({ monthsFetched: 0, savedGames: 0, totalGames: 0 }));
    render(<SyncPanel profile={null} />);
    const input = screen.getByLabelText('Chess.com username');
    fireEvent.change(input, { target: { value: 'newuser' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sync games' }));

    expect(
      await screen.findByText(
        'No public standard games found for alexmorgan yet. Check the spelling or try a wider range.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Analyze latest game' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'More options' }));
    fireEvent.click(screen.getByRole('button', { name: '3 months' }));
    expect(screen.queryByText(/No public standard games found/)).not.toBeInTheDocument();

    mockSync.mockResolvedValueOnce(result({ monthsFetched: 1, savedGames: 1, totalGames: 1 }));
    fireEvent.click(screen.getByRole('button', { name: 'Sync games' }));
    expect(
      await screen.findByText('Sync complete — 1 game from 1 month. Library: 1 game.'),
    ).toBeInTheDocument();
    expect(mockSync).toHaveBeenLastCalledWith(
      expect.objectContaining({ username: 'newuser', monthsBack: 3 }),
    );
  });

  it('shows friendly API errors in an alert and retries from the banner', async () => {
    mockSync.mockRejectedValueOnce(new ChesscomApiError('not_found', 'missing'));
    mockSync.mockResolvedValueOnce(result());
    render(<SyncPanel profile={PROFILE} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sync games' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent("We couldn't find that chess.com username");
    expect(screen.getByLabelText('Chess.com username')).not.toHaveAttribute('aria-invalid');

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/Sync complete/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('explains a partial sync when a later month fails', async () => {
    mockSync.mockRejectedValueOnce(
      new SyncInterruptedError(
        result({ monthsFetched: 1, savedGames: 4, totalGames: 4 }),
        new ChesscomApiError('network', 'Could not reach chess.com.'),
      ),
    );
    render(<SyncPanel profile={PROFILE} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sync games' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Imported 4 games from 1 month before the sync stopped.');
    expect(alert).toHaveTextContent(
      "Couldn't reach chess.com. Check your connection and try again.",
    );
    expect(alert).toHaveTextContent('Retry to finish the remaining months.');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('lets the user cancel an in-flight sync', async () => {
    mockSync.mockImplementation(
      (options) =>
        new Promise<SyncResult>((_resolve, reject) => {
          options.signal?.addEventListener('abort', () => reject(abortError()));
        }),
    );
    render(<SyncPanel profile={PROFILE} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sync games' }));
    expect(screen.getByText('Preparing sync…')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(
        screen.getByText('Sync cancelled. Your existing library is unchanged.'),
      ).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Sync games' })).toBeEnabled();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });
});
