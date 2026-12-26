import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../db/database';
import { listLibraryGames } from '../../db/repositories';
import { DRAW_PGN, SCHOLARS_PGN } from '../../test/fixtures/chesscom';
import { PgnImportPanel } from './PgnImportPanel';

function pgnFile(text: string, name = 'en-croissant.pgn'): File {
  return new File([text], name, { type: 'text/plain' });
}

async function clearDb() {
  await db.games.clear();
  await db.profile.clear();
}

beforeEach(async () => {
  await clearDb();
});

afterEach(async () => {
  await clearDb();
});

describe('PgnImportPanel', () => {
  it('requires a file before importing', async () => {
    render(<PgnImportPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Import PGN games' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose a PGN file first.');
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Import PGN games' })).toBeEnabled();
  });

  it('imports a selected PGN file, reports totals and refreshes the library', async () => {
    render(<PgnImportPanel />);
    const input = screen.getByLabelText('Choose PGN file');
    fireEvent.change(input, { target: { files: [pgnFile(SCHOLARS_PGN)] } });
    expect(screen.getByText('en-croissant.pgn')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Your username (optional)'), {
      target: { value: 'alexmorgan' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Import PGN games' }));

    expect(await screen.findByText('Imported 1 game. Library: 1 game.')).toBeInTheDocument();
    const games = await listLibraryGames(db);
    expect(games).toHaveLength(1);
    expect(games[0]).toMatchObject({
      source: 'pgn',
      username: 'alexmorgan',
      userColor: 'white',
      userOutcome: 'win',
    });
  });

  it('uses the fallback side when the username does not match either player', async () => {
    render(<PgnImportPanel />);
    fireEvent.change(screen.getByLabelText('Choose PGN file'), {
      target: { files: [pgnFile(DRAW_PGN)] },
    });
    fireEvent.change(screen.getByLabelText('Your username (optional)'), {
      target: { value: 'nobody' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Black' }));
    expect(screen.getByRole('button', { name: 'Black' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Import PGN games' }));

    expect(await screen.findByText('Imported 1 game. Library: 1 game.')).toBeInTheDocument();
    const [game] = await listLibraryGames(db);
    expect(game).toMatchObject({ userColor: 'black', username: 'nobody', userOutcome: 'draw' });
  });

  it('reports skipped games and friendly file errors', async () => {
    const onImported = vi.fn();
    const onBrowseLibrary = vi.fn();
    render(<PgnImportPanel onImported={onImported} onBrowseLibrary={onBrowseLibrary} />);
    fireEvent.change(screen.getByLabelText('Choose PGN file'), {
      target: {
        files: [
          pgnFile(
            '[Event "x"]\n[White "a"]\n[Black "b"]\n[Result "*"]\n\n1. e4 *',
            'incomplete.pgn',
          ),
        ],
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Import PGN games' }));
    expect(
      await screen.findByText(
        'No standard games found in that PGN file (1 skipped). Try another export or source.',
      ),
    ).toBeInTheDocument();
    expect(onImported).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'View library' }));
    expect(onBrowseLibrary).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByLabelText('Choose PGN file'), {
      target: { files: [pgnFile('   ', 'empty.pgn')] },
    });
    expect(screen.queryByText(/No standard games found/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Import PGN games' }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('That PGN file is empty.');
    });
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Your username (optional)'), {
      target: { value: 'alexmorgan' },
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('mentions skipped games alongside imported ones', async () => {
    render(<PgnImportPanel />);
    const skipped = '[Event "x"]\n[White "a"]\n[Black "b"]\n[Result "*"]\n\n1. e4 *';
    fireEvent.change(screen.getByLabelText('Choose PGN file'), {
      target: { files: [pgnFile(`${SCHOLARS_PGN}\n\n${skipped}`)] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Import PGN games' }));
    expect(
      await screen.findByText('Imported 1 game, 1 skipped. Library: 1 game.'),
    ).toBeInTheDocument();
  });

  it('offers next-step actions and reports callbacks after a PGN import', async () => {
    const onOpenGame = vi.fn();
    const onBrowseLibrary = vi.fn();
    const onImported = vi.fn();
    const onBusyChange = vi.fn();
    render(
      <PgnImportPanel
        analyzeGameId="pgn:abc"
        onOpenGame={onOpenGame}
        onBrowseLibrary={onBrowseLibrary}
        onImported={onImported}
        onBusyChange={onBusyChange}
      />,
    );
    fireEvent.change(screen.getByLabelText('Choose PGN file'), {
      target: { files: [pgnFile(SCHOLARS_PGN)] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Import PGN games' }));
    await screen.findByText('Imported 1 game. Library: 1 game.');

    fireEvent.click(screen.getByRole('button', { name: 'Analyze next game' }));
    expect(onOpenGame).toHaveBeenCalledWith('pgn:abc');
    fireEvent.click(screen.getByRole('button', { name: 'View library' }));
    expect(onBrowseLibrary).toHaveBeenCalledTimes(1);
    expect(onImported).toHaveBeenCalledTimes(1);
    expect(onBusyChange).toHaveBeenNthCalledWith(1, true);
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
  });
});
