import { describe, expect, it } from 'vitest';
import { makeAnalysis, makeGame, makeMove } from '../../test/fixtures/puzzles';
import {
  buildGameWeaknessProfile,
  buildWeaknessProfile,
  toGenerationProfile,
} from './weaknessProfile';

describe('buildWeaknessProfile', () => {
  it('aggregates analyzed games, themes, phases, openings and accuracy', () => {
    const gameA = makeGame({ uuid: 'game-a' });
    const gameB = makeGame({ uuid: 'game-b', url: 'https://www.chess.com/game/live/2002' });
    const gameC = makeGame({ uuid: 'game-c', url: 'https://www.chess.com/game/live/2003' });
    const profile = buildWeaknessProfile({
      games: [gameA, gameB, gameC],
      analyses: [
        makeAnalysis({ gameId: gameA.id, accuracy: 80, completedAt: 1000 }),
        makeAnalysis({ gameId: gameB.id, accuracy: 70, completedAt: 2000 }),
        makeAnalysis({ gameId: gameC.id, status: 'pending', accuracy: null, completedAt: null }),
      ],
      moveEvals: [
        makeMove({
          gameId: gameA.id,
          ply: 1,
          moveNumber: 1,
          color: 'w',
          classification: 'blunder',
          tags: ['missed_mate'],
          winPercentDrop: 50,
        }),
        makeMove({
          gameId: gameA.id,
          ply: 2,
          moveNumber: 1,
          color: 'b',
          classification: 'blunder',
          tags: ['missed_capture'],
          winPercentDrop: 99,
        }),
        makeMove({
          gameId: gameB.id,
          ply: 21,
          moveNumber: 21,
          color: 'w',
          classification: 'mistake',
          tags: [],
          winPercentDrop: 20,
        }),
        makeMove({
          gameId: gameB.id,
          ply: 31,
          moveNumber: 31,
          color: 'w',
          classification: 'blunder',
          tags: ['missed_fork'],
          winPercentDrop: 30,
        }),
        makeMove({
          gameId: gameC.id,
          ply: 1,
          moveNumber: 1,
          color: 'w',
          classification: 'blunder',
          tags: ['allowed_mate'],
          winPercentDrop: 99,
        }),
      ],
    });

    expect(profile.analyzedGames).toBe(2);
    expect(profile.totalGames).toBe(3);
    expect(profile.averageAccuracy).toBe(75);
    expect(profile.blunderRate).toBe(66.7);
    expect(profile.themes.map((entry) => entry.theme)).toEqual([
      'missed_mate',
      'missed_fork',
      'positional',
    ]);
    expect(profile.weakThemes).toEqual(['missed_mate', 'missed_fork', 'positional']);
    expect(profile.themes[0]).toMatchObject({
      theme: 'missed_mate',
      mistakes: 1,
      weightedLoss: 50,
      averageLoss: 50,
    });
    expect(profile.phases).toEqual([
      { phase: 'opening', moves: 1, blunders: 1, blunderRate: 100 },
      { phase: 'middlegame', moves: 1, blunders: 0, blunderRate: 0 },
      { phase: 'endgame', moves: 1, blunders: 1, blunderRate: 100 },
    ]);
    expect(profile.openings[0]).toMatchObject({ games: 2 });
    expect(profile.openings).toHaveLength(1);
  });

  it('builds a single-game profile from only that game and its move evaluations', () => {
    const game = makeGame({
      uuid: 'game-a',
      pgn: '[Event "Test"]\n\n1. e4 e5 2. Nf3 Nc6 *',
    });
    const otherGame = makeGame({
      uuid: 'game-b',
      url: 'https://www.chess.com/game/live/2002',
    });
    const profile = buildGameWeaknessProfile(
      game,
      makeAnalysis({ gameId: game.id, accuracy: 81, completedAt: 1000 }),
      [
        makeMove({
          gameId: game.id,
          ply: 1,
          moveNumber: 1,
          color: 'w',
          classification: 'blunder',
          tags: ['missed_capture'],
          winPercentDrop: 44,
        }),
        makeMove({
          gameId: game.id,
          ply: 2,
          moveNumber: 1,
          color: 'b',
          classification: 'blunder',
          tags: ['missed_mate'],
          winPercentDrop: 99,
        }),
        makeMove({
          gameId: otherGame.id,
          ply: 1,
          moveNumber: 1,
          color: 'w',
          classification: 'blunder',
          tags: ['allowed_mate'],
          winPercentDrop: 99,
        }),
      ],
    );

    expect(profile.analyzedGames).toBe(1);
    expect(profile.totalGames).toBe(1);
    expect(profile.averageAccuracy).toBe(81);
    expect(profile.weakThemes).toEqual(['missed_capture']);
    expect(profile.openings).toEqual([
      { name: game.opening?.trim() || game.eco?.trim(), games: 1, accuracy: 81 },
    ]);
  });

  it('handles an empty library and strips UI fields for the payload', () => {
    const profile = buildWeaknessProfile({ games: [], analyses: [], moveEvals: [] });
    expect(profile).toEqual({
      analyzedGames: 0,
      totalGames: 0,
      averageAccuracy: null,
      blunderRate: null,
      themes: [],
      phases: [
        { phase: 'opening', moves: 0, blunders: 0, blunderRate: null },
        { phase: 'middlegame', moves: 0, blunders: 0, blunderRate: null },
        { phase: 'endgame', moves: 0, blunders: 0, blunderRate: null },
      ],
      openings: [],
      weakThemes: [],
    });
    expect('weakThemes' in toGenerationProfile(profile)).toBe(false);
  });
});
