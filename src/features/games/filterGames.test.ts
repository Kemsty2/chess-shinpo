import { describe, expect, it } from 'vitest';
import type { GameEntity } from '../../db/database';
import { GAME_DRAW, GAME_LOSS, GAME_WIN, USERNAME } from '../../test/fixtures/chesscom';
import { makeAnalysis } from '../../test/fixtures/puzzles';
import { mapChesscomGame } from '../import/gameMapper';
import {
  filterGames,
  getOpponentUsername,
  parseDateBoundarySeconds,
  type GameLibraryFilters,
} from './filterGames';

function gameFrom(record: Parameters<typeof mapChesscomGame>[0]): GameEntity {
  const mapped = mapChesscomGame(record, USERNAME, 1000);
  if (!mapped) throw new Error('fixture did not map');
  return mapped;
}

const LOSS = gameFrom(GAME_LOSS);
const WIN = gameFrom(GAME_WIN);
const DRAW = gameFrom(GAME_DRAW);
const GAMES = [DRAW, WIN, LOSS];

const BASE: GameLibraryFilters = {
  search: '',
  timeClass: 'all',
  outcome: 'all',
  fromDate: '',
  toDate: '',
};

function localDateString(unixSeconds: number): string {
  const date = new Date(unixSeconds * 1000);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

describe('parseDateBoundarySeconds', () => {
  it('returns start and end of day in Unix seconds', () => {
    const start = parseDateBoundarySeconds('2026-01-01', false);
    const end = parseDateBoundarySeconds('2026-01-01', true);
    expect(start).toBe(Math.floor(new Date(2026, 0, 1, 0, 0, 0, 0).getTime() / 1000));
    expect(end).toBe(Math.floor(new Date(2026, 0, 1, 23, 59, 59, 0).getTime() / 1000));
    expect(end! - start!).toBe(86399);
  });

  it('returns null for empty or invalid dates', () => {
    expect(parseDateBoundarySeconds('', false)).toBeNull();
    expect(parseDateBoundarySeconds('not-a-date', false)).toBeNull();
    expect(parseDateBoundarySeconds('2026-13-01', false)).toBeNull();
    expect(parseDateBoundarySeconds('2026-02-31', false)).toBeNull();
    expect(parseDateBoundarySeconds('2026-00-10', false)).toBeNull();
    expect(parseDateBoundarySeconds('2026-01-00', false)).toBeNull();
    expect(parseDateBoundarySeconds('2026-01-32', false)).toBeNull();
  });
});

describe('getOpponentUsername', () => {
  it('returns the other player for both colors', () => {
    expect(getOpponentUsername(LOSS)).toBe('danielk');
    expect(getOpponentUsername(DRAW)).toBe('marco');
  });
});

describe('filterGames', () => {
  it('returns all games with empty filters', () => {
    expect(filterGames(GAMES, BASE)).toEqual(GAMES);
  });

  it('filters by time class and result', () => {
    expect(filterGames(GAMES, { ...BASE, timeClass: 'rapid' })).toEqual([WIN]);
    expect(filterGames(GAMES, { ...BASE, outcome: 'loss' })).toEqual([LOSS]);
    expect(filterGames(GAMES, { ...BASE, timeClass: 'bullet', outcome: 'draw' })).toEqual([DRAW]);
    expect(filterGames(GAMES, { ...BASE, timeClass: 'rapid', outcome: 'draw' })).toEqual([]);
  });

  it('searches opponent, player names, opening, ECO and time class', () => {
    expect(filterGames(GAMES, { ...BASE, search: 'DANIELK' })).toEqual([LOSS]);
    expect(filterGames(GAMES, { ...BASE, search: 'italian' })).toEqual([LOSS]);
    expect(filterGames(GAMES, { ...BASE, search: 'c20' })).toEqual([WIN]);
    expect(filterGames(GAMES, { ...BASE, search: '  marco  ' })).toEqual([DRAW]);
    expect(filterGames(GAMES, { ...BASE, search: 'alexmorgan' })).toEqual(GAMES);
    expect(filterGames(GAMES, { ...BASE, search: 'rapid' })).toEqual([WIN]);
    expect(filterGames(GAMES, { ...BASE, search: 'no-such-game' })).toEqual([]);
  });

  it('filters by completed analysis status', () => {
    const analyses = new Map([
      [WIN.id, makeAnalysis({ gameId: WIN.id })],
      [LOSS.id, makeAnalysis({ gameId: LOSS.id, status: 'failed' })],
      [DRAW.id, makeAnalysis({ gameId: DRAW.id, status: 'done', analyzedMoves: 4 })],
    ]);

    expect(filterGames(GAMES, { ...BASE, analysis: 'analyzed' }, analyses)).toEqual([WIN]);
    expect(filterGames(GAMES, { ...BASE, analysis: 'unanalyzed' }, analyses)).toEqual([DRAW, LOSS]);
    expect(filterGames(GAMES, { ...BASE, analysis: 'all' }, analyses)).toEqual(GAMES);
    expect(
      filterGames(GAMES, { ...BASE, timeClass: 'rapid', analysis: 'analyzed' }, analyses),
    ).toEqual([WIN]);
    expect(
      filterGames(GAMES, { ...BASE, timeClass: 'rapid', analysis: 'unanalyzed' }, analyses),
    ).toEqual([]);
  });

  it('filters by inclusive local date boundaries', () => {
    const lossDay = localDateString(LOSS.endTime);
    const winDay = localDateString(WIN.endTime);
    const drawDay = localDateString(DRAW.endTime);

    expect(filterGames(GAMES, { ...BASE, fromDate: lossDay, toDate: lossDay })).toEqual([LOSS]);
    expect(filterGames(GAMES, { ...BASE, fromDate: lossDay }).length).toBeGreaterThanOrEqual(2);
    expect(filterGames(GAMES, { ...BASE, toDate: lossDay })).toEqual([LOSS]);
    expect(filterGames(GAMES, { ...BASE, fromDate: winDay })).not.toContainEqual(LOSS);
    expect(filterGames(GAMES, { ...BASE, fromDate: winDay })).toContainEqual(WIN);
    expect(filterGames(GAMES, { ...BASE, toDate: winDay })).toContainEqual(WIN);
    expect(filterGames(GAMES, { ...BASE, toDate: winDay })).not.toContainEqual(DRAW);
    expect(filterGames(GAMES, { ...BASE, fromDate: drawDay, toDate: drawDay })).toEqual([DRAW]);
  });

  it('ignores invalid dates and returns nothing when from is after to', () => {
    expect(filterGames(GAMES, { ...BASE, fromDate: 'bad', toDate: '2026-02-31' })).toEqual(GAMES);
    expect(
      filterGames(GAMES, {
        ...BASE,
        fromDate: localDateString(DRAW.endTime),
        toDate: localDateString(LOSS.endTime),
      }),
    ).toEqual([]);
  });

  it('combines search, date, outcome and time filters', () => {
    expect(
      filterGames(GAMES, {
        search: 'alexmorgan',
        timeClass: 'rapid',
        outcome: 'win',
        fromDate: localDateString(WIN.endTime),
        toDate: localDateString(WIN.endTime),
      }),
    ).toEqual([WIN]);
  });
});
