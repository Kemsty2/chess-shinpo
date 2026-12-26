import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadTextFile } from '../../lib/download';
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

beforeEach(() => {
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
        'Persistent storage is on. Your data is protected from automatic cleanup.',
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

  it('disables storage protection when persistence is unsupported', async () => {
    getStorageStatusMock.mockResolvedValue(status({ supported: false, persisted: false }));
    render(<KeepDataCard />);

    const protect = await screen.findByRole('button', { name: 'Keep data on this device' });
    await waitFor(() => expect(protect).toBeDisabled());
  });

  it('stays dismissed after Not now is chosen', async () => {
    const { unmount } = render(<KeepDataCard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Not now' }));

    expect(screen.queryByRole('heading', { name: 'Protect your local library' })).toBeNull();
    expect(window.localStorage.getItem(DATA_PROTECTION_DISMISSED_KEY)).toBe('1');

    unmount();
    render(<KeepDataCard />);
    expect(screen.queryByRole('heading', { name: 'Protect your local library' })).toBeNull();
  });
});
