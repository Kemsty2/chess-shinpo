import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_VERSION } from '../../app/appVersion';
import { THEME_STORAGE_KEY } from '../../app/theme-context';
import { LOCALE_STORAGE_KEY } from '../../i18n';
import { ThemeProvider } from '../../app/ThemeProvider';
import { db } from '../../db/database';
import { saveLichessUsername, saveUsername } from '../../db/repositories';
import { getSettings, saveSettings } from '../../db/settingsRepositories';
import { makeAnalysis, makeGame, makePuzzle } from '../../test/fixtures/puzzles';
import { downloadTextFile } from '../../lib/download';
import { BACKUP_APP, BACKUP_SCHEMA_VERSION, serializeBackup, type BackupFile } from './backup';
import { SettingsPage } from './SettingsPage';

vi.mock('../../lib/download', () => ({
  downloadTextFile: vi.fn(),
}));

const downloadMock = vi.mocked(downloadTextFile);
const originalStorage = Object.getOwnPropertyDescriptor(navigator, 'storage');

async function clearDb() {
  await Promise.all([
    db.profile.clear(),
    db.games.clear(),
    db.syncMonths.clear(),
    db.analyses.clear(),
    db.moveEvals.clear(),
    db.evalCache.clear(),
    db.puzzles.clear(),
    db.reviewEvents.clear(),
    db.settings.clear(),
  ]);
}

function renderSettings() {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={['/settings']}>
        <SettingsPage />
      </MemoryRouter>
    </ThemeProvider>,
  );
}

async function waitForReady() {
  await screen.findByRole('heading', { name: 'Analysis defaults' });
}

function importFixture(): BackupFile {
  const game = makeGame({ uuid: 'imported-game' });
  return {
    app: BACKUP_APP,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: '2026-12-25T10:00:00.000Z',
    data: {
      profile: [
        {
          id: 'local',
          chesscomUsername: 'restoreduser',
          lastSyncedAt: 1234,
          updatedAt: 1000,
        },
      ],
      games: [game],
      syncMonths: [],
      analyses: [],
      moveEvals: [],
      puzzles: [makePuzzle({ id: `${game.id}:9`, gameId: game.id })],
      reviewEvents: [],
      settings: [
        {
          id: 'local',
          analysisDepth: 18,
          thresholds: { excellent: 2, inaccuracy: 10, mistake: 20, miss: 25, blunder: 30 },
          updatedAt: 1000,
        },
      ],
    },
  };
}

function backupFile(backup: BackupFile): File {
  return new File([serializeBackup(backup)], 'backup.json', { type: 'application/json' });
}

function installMatchMedia(matches: boolean) {
  let listener: ((event: MediaQueryListEvent) => void) | null = null;
  const mql = {
    matches,
    media: '(prefers-color-scheme: dark)',
    addEventListener: vi.fn((_type: string, callback: (event: MediaQueryListEvent) => void) => {
      listener = callback;
    }),
    removeEventListener: vi.fn(),
  };
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn(() => mql),
  });
  return {
    emit(next: boolean) {
      mql.matches = next;
      listener?.({ matches: next } as MediaQueryListEvent);
    },
  };
}

function installStorage(storage: unknown) {
  Object.defineProperty(navigator, 'storage', {
    configurable: true,
    value: storage,
  });
}

beforeEach(async () => {
  await clearDb();
  downloadMock.mockReset();
  document.title = '';
});

afterEach(async () => {
  await clearDb();
  if (originalStorage) {
    Object.defineProperty(navigator, 'storage', originalStorage);
  } else {
    delete (navigator as unknown as Record<string, unknown>).storage;
  }
  delete (window as unknown as { matchMedia?: unknown }).matchMedia;
});

describe('SettingsPage', () => {
  it('shows all settings sections with linked profile and defaults', async () => {
    await saveUsername('alexmorgan');
    renderSettings();
    await waitForReady();

    expect(screen.getByRole('heading', { name: 'Accounts & import' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Appearance' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Backup & restore' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Storage & offline' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Clear local data' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'About' })).toBeInTheDocument();
    expect(screen.getByText(`Version ${APP_VERSION}`)).toBeInTheDocument();
    const sectionNav = screen.getByRole('navigation', { name: 'Settings sections' });
    expect(within(sectionNav).getByRole('link', { name: 'Accounts & import' })).toHaveAttribute(
      'href',
      '#settings-accounts',
    );
    expect(within(sectionNav).getByRole('link', { name: 'Analysis' })).toHaveAttribute(
      'href',
      '#settings-analysis',
    );
    expect(within(sectionNav).getByRole('link', { name: 'Clear data' })).toHaveAttribute(
      'href',
      '#settings-clear',
    );
    expect(within(sectionNav).getByRole('link', { name: 'About' })).toHaveAttribute(
      'href',
      '#settings-about',
    );
    expect(await screen.findByLabelText('Chess.com username')).toHaveValue('alexmorgan');

    expect(screen.getByRole('button', { name: 'Quick · depth 12' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Deep · depth 18' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByLabelText('Excellent')).toHaveValue(2);
    expect(screen.getByLabelText('Inaccuracy')).toHaveValue(10);
    expect(screen.getByLabelText('Mistake')).toHaveValue(20);
    expect(screen.getByLabelText('Miss')).toHaveValue(25);
    expect(screen.getByLabelText('Blunder')).toHaveValue(30);
    expect(screen.getByRole('button', { name: 'Light' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('tells the user when no account is linked yet', async () => {
    renderSettings();
    await waitForReady();
    expect(screen.getByText(/No chess.com or Lichess account linked yet/)).toBeInTheDocument();
  });

  it('shows both linked account handles and prefills the Lichess tab', async () => {
    const user = userEvent.setup();
    await saveUsername('alexmorgan');
    await saveLichessUsername('thibault');
    renderSettings();
    await waitForReady();

    expect(screen.getByText(/Linked as @alexmorgan, @thibault/)).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Lichess' }));
    expect(screen.getByLabelText('Lichess username')).toHaveValue('thibault');
  });

  it('saves analysis depth and restores analysis defaults', async () => {
    const user = userEvent.setup();
    renderSettings();
    await waitForReady();

    await user.click(screen.getByRole('button', { name: 'Deep · depth 18' }));
    await waitFor(async () => {
      expect((await getSettings()).analysisDepth).toBe(18);
    });
    expect(await screen.findByText('Analysis defaults saved.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Deep · depth 18' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.clear(screen.getByLabelText('Inaccuracy'));
    await user.type(screen.getByLabelText('Inaccuracy'), '8');
    await user.click(screen.getByRole('button', { name: 'Save thresholds' }));
    await waitFor(async () => {
      expect((await getSettings()).thresholds.inaccuracy).toBe(8);
    });

    await user.click(screen.getByRole('button', { name: 'Restore defaults' }));
    expect(await screen.findByText('Analysis defaults restored.')).toBeInTheDocument();
    await waitFor(async () => {
      expect(await getSettings()).toEqual({
        analysisDepth: 12,
        thresholds: { excellent: 2, inaccuracy: 10, mistake: 20, miss: 25, blunder: 30 },
      });
    });
    expect(screen.getByRole('button', { name: 'Quick · depth 12' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByLabelText('Excellent')).toHaveValue(2);
    expect(screen.getByLabelText('Inaccuracy')).toHaveValue(10);
    expect(screen.getByLabelText('Mistake')).toHaveValue(20);
    expect(screen.getByLabelText('Miss')).toHaveValue(25);
    expect(screen.getByLabelText('Blunder')).toHaveValue(30);
  });

  it('validates classification thresholds before saving', async () => {
    const user = userEvent.setup();
    renderSettings();
    await waitForReady();

    const excellent = screen.getByLabelText('Excellent');
    const inaccuracy = screen.getByLabelText('Inaccuracy');
    const mistake = screen.getByLabelText('Mistake');
    const miss = screen.getByLabelText('Miss');
    const blunder = screen.getByLabelText('Blunder');

    await user.clear(excellent);
    await user.type(excellent, '1');
    await user.clear(inaccuracy);
    await user.type(inaccuracy, '5');
    await user.clear(mistake);
    await user.type(mistake, '15');
    await user.clear(miss);
    await user.type(miss, '20');
    await user.clear(blunder);
    await user.type(blunder, '40');
    await user.click(screen.getByRole('button', { name: 'Save thresholds' }));

    expect(await screen.findByText('Thresholds saved.')).toBeInTheDocument();
    await waitFor(async () => {
      expect((await getSettings()).thresholds).toEqual({
        excellent: 1,
        inaccuracy: 5,
        mistake: 15,
        miss: 20,
        blunder: 40,
      });
    });

    await user.clear(inaccuracy);
    await user.type(inaccuracy, '30');
    await user.clear(mistake);
    await user.type(mistake, '20');
    await user.clear(blunder);
    await user.type(blunder, '10');
    await user.click(screen.getByRole('button', { name: 'Save thresholds' }));

    expect(
      await screen.findByRole('alert', {
        name: undefined,
      }),
    ).toHaveTextContent(
      'Thresholds must increase: Excellent must be at most Inaccuracy, Mistake and Blunder must increase above it, with Miss between Mistake and Blunder.',
    );
    expect((await getSettings()).thresholds).toEqual({
      excellent: 1,
      inaccuracy: 5,
      mistake: 15,
      miss: 20,
      blunder: 40,
    });

    await user.clear(inaccuracy);
    await user.click(screen.getByRole('button', { name: 'Save thresholds' }));
    expect(screen.getByText('Enter a whole number between 1 and 100.')).toBeInTheDocument();
    expect(inaccuracy).toHaveAttribute('aria-invalid', 'true');
  });

  it('switches between system, light and dark appearance preferences', async () => {
    const user = userEvent.setup();
    const media = installMatchMedia(true);
    renderSettings();
    await waitForReady();

    expect(document.documentElement).toHaveAttribute('data-theme', 'light');

    await user.click(screen.getByRole('button', { name: 'System' }));
    await waitFor(() => {
      expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    });
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('system');
    expect(screen.getByRole('button', { name: 'System' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/Currently showing Night Club/)).toBeInTheDocument();

    act(() => {
      media.emit(false);
    });
    await waitFor(() => {
      expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    });

    await user.click(screen.getByRole('button', { name: 'Dark' }));
    await waitFor(() => {
      expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    });
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    await user.click(screen.getByRole('button', { name: 'Light' }));
    await waitFor(() => {
      expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    });
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('exports a JSON backup and reports errors', async () => {
    const user = userEvent.setup();
    const game = makeGame({ uuid: 'export-game' });
    await db.games.put(game);
    await db.puzzles.put(makePuzzle({ id: `${game.id}:9`, gameId: game.id }));
    renderSettings();
    await waitForReady();

    await user.click(screen.getByRole('button', { name: 'Export backup' }));
    expect(await screen.findByText('Backup exported — 1 game, 1 puzzle.')).toBeInTheDocument();

    expect(downloadMock).toHaveBeenCalledTimes(1);
    const [filename, contents] = downloadMock.mock.calls[0] ?? [];
    expect(filename).toMatch(/^chess-shinpo-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const parsed = JSON.parse(contents as string) as BackupFile;
    expect(parsed.app).toBe('chess-shinpo');
    expect(parsed.data.games).toHaveLength(1);
    expect(parsed.data.puzzles).toHaveLength(1);

    downloadMock.mockImplementationOnce(() => {
      throw new Error('Downloads are not supported in this browser.');
    });
    await user.click(screen.getByRole('button', { name: 'Export backup' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Downloads are not supported in this browser.',
    );
  });

  it('previews and confirms a backup import before replacing local data', async () => {
    const user = userEvent.setup();
    await saveUsername('alexmorgan');
    const oldGame = makeGame({ uuid: 'old-game' });
    await db.games.put(oldGame);
    renderSettings();
    await waitForReady();

    const input = screen.getByLabelText('Choose backup file');

    await user.upload(input, new File(['not json'], 'bad.json', { type: 'application/json' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That file is not valid JSON.');
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.upload(input, backupFile(importFixture()));
    const dialog = await screen.findByRole('dialog', { name: 'Import backup?' });
    expect(dialog).toHaveTextContent('This backup contains 1 game, 0 analyses, 1 puzzle.');
    expect(dialog).toHaveTextContent(/replaces all games/i);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await db.games.get(oldGame.id)).toBeDefined();

    await user.upload(input, backupFile(importFixture()));
    await screen.findByRole('dialog', { name: 'Import backup?' });
    await user.click(screen.getByRole('button', { name: 'Replace local data' }));

    expect(await screen.findByText('Backup imported — 1 game, 1 puzzle.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await db.games.get(oldGame.id)).toBeUndefined();
    expect(await db.games.get('imported-game')).toBeDefined();
    expect((await db.profile.get('local'))?.chesscomUsername).toBe('restoreduser');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Deep · depth 18' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });
    expect(await screen.findByLabelText('Chess.com username')).toHaveValue('restoreduser');
  });

  it('clears all local data only after confirmation', async () => {
    const user = userEvent.setup();
    await saveUsername('alexmorgan');
    const game = makeGame({ uuid: 'clear-game' });
    await db.games.put(game);
    await db.analyses.put(makeAnalysis({ gameId: game.id }));
    await db.puzzles.put(makePuzzle({ id: `${game.id}:9`, gameId: game.id }));
    await saveSettings({
      analysisDepth: 18,
      thresholds: { excellent: 2, inaccuracy: 10, mistake: 20, miss: 25, blunder: 30 },
    });
    renderSettings();
    await waitForReady();

    await user.click(screen.getByRole('button', { name: 'Clear all local data' }));
    const dialog = await screen.findByRole('dialog', { name: 'Clear all local data?' });
    expect(dialog).toHaveTextContent(/1 game/);
    expect(dialog).toHaveTextContent(/1 analysis/);
    expect(dialog).toHaveTextContent(/1 puzzle/);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await db.games.count()).toBe(1);

    await user.click(screen.getByRole('button', { name: 'Clear all local data' }));
    await screen.findByRole('dialog', { name: 'Clear all local data?' });
    await user.click(screen.getByRole('button', { name: 'Delete everything' }));

    expect(await screen.findByText('All local data cleared.')).toBeInTheDocument();
    await waitFor(async () => {
      expect(await db.games.count()).toBe(0);
      expect(await db.profile.count()).toBe(0);
      expect(await db.analyses.count()).toBe(0);
      expect(await db.puzzles.count()).toBe(0);
      expect(await db.settings.count()).toBe(0);
    });
    expect(screen.getByRole('button', { name: 'Quick · depth 12' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('shows storage status and requests persistent storage', async () => {
    const user = userEvent.setup();
    const persist = vi.fn().mockResolvedValue(true);
    const persisted = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
    installStorage({
      persisted,
      persist,
      estimate: vi.fn().mockResolvedValue({ usage: 2048, quota: 1024 * 1024 }),
    });
    renderSettings();
    await waitForReady();

    expect(
      await screen.findByText('Using 2.0 KB of 1.0 MB available on this device.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('May be cleared by the browser if device storage runs low.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Keep data on this device' }));
    expect(
      await screen.findByText(
        'Persistent storage is on. Your data is less likely to be cleared automatically.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Less likely to be cleared automatically.')).toBeInTheDocument();
    expect(persist).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Keep data on this device' })).toBeNull();
  });

  it('explains when persistent storage is declined or unsupported', async () => {
    const user = userEvent.setup();
    installStorage({
      persisted: vi.fn().mockResolvedValue(false),
      persist: vi.fn().mockResolvedValue(false),
      estimate: vi.fn().mockResolvedValue({}),
    });
    renderSettings();
    await waitForReady();

    const persistButton = await screen.findByRole('button', {
      name: 'Keep data on this device',
    });
    await user.click(persistButton);
    expect(
      await screen.findByText(
        'The browser declined persistent storage. Export a backup to keep your data safe.',
      ),
    ).toBeInTheDocument();

    installStorage(undefined);
    renderSettings();
    expect(
      await screen.findByText(/This browser manages storage automatically/),
    ).toBeInTheDocument();
  });

  it('switches the app language to French, persists it and restores English', async () => {
    const user = userEvent.setup();
    renderSettings();
    await waitForReady();

    expect(screen.getByRole('heading', { name: 'Language' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Français' }));

    expect(screen.getByRole('heading', { name: 'Langue' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Paramètres' })).toBeInTheDocument();
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('fr');
    expect(document.documentElement.lang).toBe('fr');

    await user.click(screen.getByRole('button', { name: 'English' }));

    expect(screen.getByRole('heading', { name: 'Language' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });
});
