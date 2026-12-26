import { describe, expect, it } from 'vitest';
import type { GameEntity } from '../../db/database';
import { analyzeLatestHref, gameEntryHref, pickAnalyzeTarget, pickNextStep } from './nextStep';

function game(id: string, endTime: number, importedAt = 1000): GameEntity {
  return {
    id,
    url: `https://www.chess.com/game/live/${id}`,
    username: 'alexmorgan',
    userColor: 'white',
    userOutcome: 'win',
    white: { username: 'alexmorgan', rating: null, result: 'win' },
    black: { username: 'rival', rating: null, result: 'resigned' },
    result: '1-0',
    timeClass: 'rapid',
    timeControl: '600',
    rated: true,
    opening: null,
    eco: null,
    pgn: '',
    endTime,
    importedAt,
    analysisStatus: 'pending',
  };
}

describe('pickNextStep', () => {
  it('asks new users to import their games', () => {
    expect(pickNextStep({ hasProfile: false, games: [], analyses: [] })).toEqual({
      status: 'connect',
      gameId: null,
      href: '/',
      actionLabel: 'Import games',
    });
  });

  it('asks synced users without games to import games', () => {
    expect(pickNextStep({ hasProfile: true, games: [], analyses: [] })).toEqual({
      status: 'sync',
      gameId: null,
      href: '/games',
      actionLabel: 'Import games',
    });
  });

  it('analyzes imported games even when no chess.com or Lichess profile is linked', () => {
    const step = pickNextStep({
      hasProfile: false,
      games: [game('pgn-game', 1000)],
      analyses: [],
    });
    expect(step).toMatchObject({
      status: 'analyze',
      gameId: 'pgn-game',
      actionLabel: 'Analyze next game',
    });
  });

  it('picks the newest unanalyzed game and deep-links a quick analysis', () => {
    const older = game('older', 1000);
    const newer = game('newer', 2000);
    const oldest = game('oldest', 500);
    const step = pickNextStep({
      hasProfile: true,
      games: [older, newer, oldest],
      analyses: [
        { gameId: 'newer', status: 'done' },
        { gameId: 'older', status: 'failed' },
      ],
    });
    expect(step).toEqual({
      status: 'analyze',
      gameId: 'older',
      href: analyzeLatestHref('older'),
      actionLabel: 'Analyze next game',
    });
  });

  it('opens the latest game once every game has been analyzed', () => {
    const step = pickNextStep({
      hasProfile: true,
      games: [game('a', 1000), game('b', 2000)],
      analyses: [
        { gameId: 'a', status: 'done' },
        { gameId: 'b', status: 'done' },
      ],
    });
    expect(step).toEqual({
      status: 'review',
      gameId: 'b',
      href: '/games/b',
      actionLabel: 'Open latest game',
    });
  });

  it('returns null analyze targets when every game has a completed analysis', () => {
    expect(
      pickAnalyzeTarget({
        games: [game('a', 1000)],
        analyses: [{ gameId: 'a', status: 'done' }],
      }),
    ).toBeNull();
  });

  it('builds review vs quick-analysis game links', () => {
    expect(gameEntryHref('game/1', true)).toBe('/games/game%2F1');
    expect(gameEntryHref('game/1', false)).toBe('/games/game%2F1?analyze=quick');
  });
});
