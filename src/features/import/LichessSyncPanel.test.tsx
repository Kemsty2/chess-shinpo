import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProfileEntity } from '../../db/database';
import { LichessApiError } from './lichess';
import { syncLichessGames, type LichessSyncOptions, type LichessSyncResult } from './syncLichess';
import { LichessSyncPanel } from './LichessSyncPanel';

vi.mock('./syncLichess', () => ({
  syncLichessGames: vi.fn(),
}));

const mockSync = vi.mocked(syncLichessGames);

const PROFILE: ProfileEntity = {
  id: 'local',
  chesscomUsername: 'alexmorgan',
  lichessUsername: 'thibault',
  lastSyncedAt: 100,
  lichessLastSyncedAt: 1767225600000,
  updatedAt: 1,
};

function abortError(): Error {
  const error = new Error('The operation was aborted.');
  error.name = 'AbortError';
  return error;
}

function result(overrides: Partial<LichessSyncResult> = {}): LichessSyncResult {
  return {
    username: 'thibault',
    savedGames: 2,
    skippedGames: 1,
    totalGames: 5,
    capped: false,
    ...overrides,
  };
}

beforeEach(() => {
  mockSync.mockReset();
});

describe('LichessSyncPanel', () => {
  it('prefills the linked Lichess username and validates input', async () => {
    render(<LichessSyncPanel profile={PROFILE} />);
    const input = screen.getByLabelText('Lichess username');
    expect(input).toHaveValue('thibault');
    expect(screen.getByText(/Last synced/)).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'a' } });
    expect(screen.queryByText(/Last synced/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sync Lichess games' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Enter a valid Lichess username (letters, numbers, _ or -).',
    );
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(mockSync).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: 'thibault' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('disables sync when empty, explains ranges and hides last-synced text for other accounts', () => {
    render(<LichessSyncPanel profile={null} />);
    expect(screen.getByRole('button', { name: 'Sync Lichess games' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Lichess username'), { target: { value: 'other' } });
    expect(screen.getByRole('button', { name: 'Sync Lichess games' })).toBeEnabled();
    expect(screen.queryByText(/Last synced/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'More options' }));
    expect(
      screen.getByText(
        '6 months is usually enough to start. All looks back all-time, capped at your latest 1000 games.',
      ),
    ).toBeInTheDocument();
  });

  it('shows progress and a success summary while syncing', async () => {
    let onProgress: LichessSyncOptions['onProgress'];
    let resolveSync: ((value: LichessSyncResult) => void) | undefined;
    mockSync.mockImplementation((options) => {
      onProgress = options.onProgress;
      return new Promise<LichessSyncResult>((resolve) => {
        resolveSync = resolve;
      });
    });

    render(<LichessSyncPanel profile={PROFILE} />);
    fireEvent.click(screen.getByRole('button', { name: 'More options' }));
    fireEvent.click(screen.getByRole('button', { name: '12 months' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sync Lichess games' }));

    expect(mockSync).toHaveBeenCalledWith(
      expect.objectContaining({
        username: 'thibault',
        monthsBack: 12,
        signal: expect.any(AbortSignal),
      }),
    );
    expect(screen.getByRole('button', { name: 'Syncing…' })).toBeDisabled();
    expect(screen.getByText('Fetching Lichess games…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();

    act(() => {
      onProgress?.({
        stage: 'saving',
        completedMonths: 1,
        monthTotal: 1,
        savedGames: 2,
        skippedGames: 1,
      });
    });
    expect(screen.getByText('Saving games…')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Lichess sync progress' })).toHaveAttribute(
      'aria-valuenow',
      '80',
    );

    await act(async () => {
      resolveSync?.(result());
    });

    expect(
      await screen.findByText(
        'Lichess sync complete — 2 games imported, 1 skipped. Library: 5 games.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sync Lichess games' })).toBeEnabled();
  });

  it('uses singular wording and handles a range with no Lichess games', async () => {
    mockSync.mockResolvedValueOnce(result({ savedGames: 0, skippedGames: 0, totalGames: 2 }));
    render(<LichessSyncPanel profile={PROFILE} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sync Lichess games' }));
    expect(
      await screen.findByText(
        'No standard Lichess games found for thibault in this range. Try a wider range or pick another source.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Analyze next game' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'More options' }));
    fireEvent.click(screen.getByRole('button', { name: '3 months' }));
    expect(screen.queryByText(/No standard Lichess games/)).not.toBeInTheDocument();

    mockSync.mockResolvedValueOnce(result({ savedGames: 1, skippedGames: 0, totalGames: 1 }));
    fireEvent.click(screen.getByRole('button', { name: 'Sync Lichess games' }));
    expect(
      await screen.findByText('Lichess sync complete — 1 game imported. Library: 1 game.'),
    ).toBeInTheDocument();
    expect(mockSync).toHaveBeenLastCalledWith(
      expect.objectContaining({ username: 'thibault', monthsBack: 3 }),
    );
  });

  it('warns when the sync hit the 1000-game cap', async () => {
    mockSync.mockResolvedValueOnce(
      result({ savedGames: 1000, skippedGames: 0, totalGames: 1000, capped: true }),
    );
    render(<LichessSyncPanel profile={PROFILE} />);
    fireEvent.click(screen.getByRole('button', { name: 'More options' }));
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sync Lichess games' }));
    expect(
      await screen.findByText(
        'Lichess sync complete — 1000 games imported. Library: 1000 games. Showing the latest 1000 games — narrow the range for older games.',
      ),
    ).toBeInTheDocument();
  });

  it('shows friendly API errors, retries retryable failures and can cancel', async () => {
    mockSync.mockRejectedValueOnce(new LichessApiError('not_found', 'missing'));
    render(<LichessSyncPanel profile={PROFILE} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sync Lichess games' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent("We couldn't find that Lichess username");
    expect(screen.getByLabelText('Lichess username')).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();

    mockSync.mockRejectedValueOnce(new LichessApiError('network', 'Could not reach Lichess.'));
    mockSync.mockResolvedValueOnce(result());
    fireEvent.click(screen.getByRole('button', { name: 'Sync Lichess games' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't reach Lichess");
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByText(
        'Lichess sync complete — 2 games imported, 1 skipped. Library: 5 games.',
      ),
    ).toBeInTheDocument();

    mockSync.mockImplementation(
      (options) =>
        new Promise<LichessSyncResult>((_resolve, reject) => {
          options.signal?.addEventListener('abort', () => reject(abortError()));
        }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Sync Lichess games' }));
    expect(screen.getByText('Fetching Lichess games…')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(
        screen.getByText('Sync cancelled. Your existing library is unchanged.'),
      ).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Sync Lichess games' })).toBeEnabled();
  });

  it('uses all-time copy when an all-range Lichess sync finds no games', async () => {
    mockSync.mockResolvedValueOnce(result({ savedGames: 0, skippedGames: 0, totalGames: 2 }));
    render(<LichessSyncPanel profile={PROFILE} />);
    fireEvent.click(screen.getByRole('button', { name: 'More options' }));
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sync Lichess games' }));
    expect(
      await screen.findByText(
        'No standard Lichess games found for thibault. Try another import source or add a PGN file.',
      ),
    ).toBeInTheDocument();
  });

  it('offers next-step actions after a successful Lichess sync', async () => {
    mockSync.mockResolvedValueOnce(result());
    const onOpenGame = vi.fn();
    const onBrowseLibrary = vi.fn();
    const onImported = vi.fn();
    const onBusyChange = vi.fn();
    render(
      <LichessSyncPanel
        profile={PROFILE}
        analyzeGameId="lichess:abc"
        onOpenGame={onOpenGame}
        onBrowseLibrary={onBrowseLibrary}
        onImported={onImported}
        onBusyChange={onBusyChange}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Sync Lichess games' }));
    await screen.findByText(
      'Lichess sync complete — 2 games imported, 1 skipped. Library: 5 games.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Analyze next game' }));
    expect(onOpenGame).toHaveBeenCalledWith('lichess:abc');
    fireEvent.click(screen.getByRole('button', { name: 'View library' }));
    expect(onBrowseLibrary).toHaveBeenCalledTimes(1);
    expect(onImported).toHaveBeenCalledTimes(1);
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
  });
});
