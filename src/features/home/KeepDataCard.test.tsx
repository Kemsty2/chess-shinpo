import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../db/database';
import { downloadTextFile } from '../../lib/download';
import { makeGame, makePuzzle } from '../../test/fixtures/puzzles';
import { clearAllData } from '../settings/backup';
import {
  getStorageStatus,
  requestPersistentStorage,
  type StorageStatus,
} from '../settings/storage';
import { DATA_PROTECTION_DISMISSED_KEY, KeepDataCard } from './KeepDataCard';

vi.mock('../../lib/download', () => ({
  downloadTextFile: vi.fn(),
}));

vi.mock('../settings/storage', () => ({
  DATA_PROTECTION_DISMISSED_KEY: 'chess-shinpo:data-protection-dismissed',
  getStorageStatus: vi.fn(),
  requestPersistentStorage: vi.fn(),
}));

const getStorageStatusMock = vi.mocked(getStorageStatus);
const requestPersistentStorageMock = vi.mocked(requestPersistentStorage);
const downloadMock = vi.mocked(downloadTextFile);

function status(overrides: Partial<StorageStatus> = {}): StorageStatus {
  return {
    supported: true,
    persisted: false,
    usage: 1024,
    quota: 1024 * 1024,
    ...overrides,
  };
}

beforeEach(async () => {
  await Promise.all([
    db.games.clear(),
    db.analyses.clear(),
    db.puzzles.clear(),
    db.reviewEvents.clear(),
    db.profile.clear(),
    db.settings.clear(),
    db.syncMonths.clear(),
    db.moveEvals.clear(),
    db.evalCache.clear(),
  ]);
  getStorageStatusMock.mockReset();
  requestPersistentStorageMock.mockReset();
  downloadMock.mockReset();
  getStorageStatusMock.mockResolvedValue(status());
  requestPersistentStorageMock.mockResolvedValue(true);
});

describe('KeepDataCard', () => {
  it('requests persistent storage and reports the result', async () => {
    getStorageStatusMock
      .mockResolvedValueOnce(status({ persisted: false }))
      .mockResolvedValueOnce(status({ persisted: true }));

    render(<KeepDataCard />);
    const protect = await screen.findByRole('button', { name: 'Keep data on this device' });
    await waitFor(() => expect(protect).toBeEnabled());

    fireEvent.click(protect);

    await waitFor(() => expect(requestPersistentStorageMock).toHaveBeenCalledTimes(1));
    expect(
      await screen.findByText(
        'Persistent storage is on. Your data is less likely to be cleared automatically.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Persistent storage is on for this device.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Storage protected' })).toBeDisabled();
  });

  it('reports when the browser declines persistent storage', async () => {
    requestPersistentStorageMock.mockResolvedValue(false);
    render(<KeepDataCard />);

    const protect = await screen.findByRole('button', { name: 'Keep data on this device' });
    await waitFor(() => expect(protect).toBeEnabled());
    fireEvent.click(protect);

    expect(
      await screen.findByText(
        'The browser declined persistent storage. Export a backup to keep your data safe.',
      ),
    ).toBeInTheDocument();
  });

  it('reports a dismissed storage permission prompt', async () => {
    requestPersistentStorageMock.mockRejectedValue(new Error('Storage blocked'));
    render(<KeepDataCard />);

    const protect = await screen.findByRole('button', { name: 'Keep data on this device' });
    await waitFor(() => expect(protect).toBeEnabled());
    fireEvent.click(protect);

    expect(await screen.findByRole('alert')).toHaveTextContent('Storage blocked');
  });

  it('starts protected when persistent storage is already granted', async () => {
    getStorageStatusMock.mockResolvedValue(status({ persisted: true }));
    render(<KeepDataCard />);

    expect(
      await screen.findByText('Persistent storage is on for this device.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Storage protected' })).toBeDisabled();
  });

  it('exports a backup file and reports its summary', async () => {
    render(<KeepDataCard />);
    await screen.findByRole('button', { name: 'Keep data on this device' });

    fireEvent.click(screen.getByRole('button', { name: 'Export backup' }));

    await waitFor(() =>
      expect(downloadMock).toHaveBeenCalledWith(
        expect.stringMatching(/^chess-shinpo-backup-\d{4}-\d{2}-\d{2}\.json$/),
        expect.any(String),
      ),
    );
    expect(await screen.findByText('Backup exported — 0 games, 0 puzzles.')).toBeInTheDocument();
  });

  it('uses singular counts in the backup summary', async () => {
    await db.games.put(makeGame());
    await db.puzzles.put(makePuzzle());
    render(<KeepDataCard />);
    await screen.findByRole('button', { name: 'Keep data on this device' });

    fireEvent.click(screen.getByRole('button', { name: 'Export backup' }));

    expect(await screen.findByText('Backup exported — 1 game, 1 puzzle.')).toBeInTheDocument();
  });

  it('reports a failed backup export', async () => {
    downloadMock.mockImplementationOnce(() => {
      throw new Error('Download blocked');
    });
    render(<KeepDataCard />);
    await screen.findByRole('button', { name: 'Keep data on this device' });

    fireEvent.click(screen.getByRole('button', { name: 'Export backup' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Download blocked');
  });

  it('disables storage protection when persistence is unsupported', async () => {
    getStorageStatusMock.mockResolvedValue(status({ supported: false, persisted: false }));
    render(<KeepDataCard />);

    const protect = await screen.findByRole('button', { name: 'Keep data on this device' });
    await waitFor(() => expect(protect).toBeDisabled());
  });

  it('stays dismissed after Don’t show again is chosen until data is cleared', async () => {
    const first = render(<KeepDataCard />);
    fireEvent.click(await screen.findByRole('button', { name: "Don't show again" }));

    expect(screen.queryByRole('heading', { name: 'Protect your local library' })).toBeNull();
    expect(window.localStorage.getItem(DATA_PROTECTION_DISMISSED_KEY)).toBe('1');

    first.unmount();
    const second = render(<KeepDataCard />);
    expect(screen.queryByRole('heading', { name: 'Protect your local library' })).toBeNull();
    second.unmount();

    await clearAllData(db);
    render(<KeepDataCard />);
    expect(
      await screen.findByRole('heading', { name: 'Protect your local library' }),
    ).toBeInTheDocument();
  });
});
