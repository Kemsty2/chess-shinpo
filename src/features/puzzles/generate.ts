import type { GameEntity, MoveEvalEntity, PuzzleEntity } from '../../db/database';
import { isSevereClassification } from '../review/review';
import { INITIAL_EASE_FACTOR } from './srs';
import { themeForTags, themesForTags } from './types';

export function buildPuzzleId(gameId: string, ply: number): string {
  return `${gameId}:${ply}`;
}

export function userMoveColor(game: Pick<GameEntity, 'userColor'>): 'w' | 'b' {
  return game.userColor === 'white' ? 'w' : 'b';
}

export function isPuzzleCandidate(move: MoveEvalEntity, userColor: 'w' | 'b'): boolean {
  return (
    move.color === userColor &&
    isSevereClassification(move.classification) &&
    move.bestMove !== null &&
    move.bestMove !== move.uci
  );
}

function bestLineFor(move: MoveEvalEntity, bestMove: string): string[] {
  if (move.bestLine && move.bestLine.length > 0 && move.bestLine[0] === bestMove) {
    return [...move.bestLine];
  }
  return [bestMove];
}

function preservesSchedule(existing: PuzzleEntity | undefined, move: MoveEvalEntity): boolean {
  return (
    existing !== undefined &&
    existing.fen === move.fenBefore &&
    existing.bestMove === move.bestMove &&
    existing.playedMove === move.uci
  );
}

/**
 * Builds puzzle rows from the user's severe mistakes in one game. Existing
 * rows keep their spaced-repetition schedule while the puzzle position and
 * best move stay unchanged; a changed puzzle starts fresh.
 */
export function buildPuzzlesForGame(
  game: GameEntity,
  moves: MoveEvalEntity[],
  now: number,
  existing: PuzzleEntity[] = [],
): PuzzleEntity[] {
  const userColor = userMoveColor(game);
  const existingById = new Map(existing.map((row) => [row.id, row]));
  const candidates = moves
    .filter((move) => isPuzzleCandidate(move, userColor))
    .sort((a, b) => a.ply - b.ply);

  return candidates.map((move) => {
    const bestMove = move.bestMove;
    if (!bestMove) throw new Error('Puzzle candidate is missing a best move.');
    const id = buildPuzzleId(game.id, move.ply);
    const previous = existingById.get(id);
    const themes = themesForTags(move.tags);
    const base = {
      id,
      gameId: game.id,
      ply: move.ply,
      moveNumber: move.moveNumber,
      sideToMove: move.color,
      fen: move.fenBefore,
      bestMove,
      bestMoveSan: move.bestMoveSan ?? bestMove,
      bestLine: bestLineFor(move, bestMove),
      playedMove: move.uci,
      playedMoveSan: move.san,
      classification: move.classification,
      tags: [...move.tags],
      themes,
      theme: themeForTags(move.tags),
      winPercentDrop: move.winPercentDrop,
      cpLoss: move.cpLoss,
    };

    if (previous && preservesSchedule(previous, move)) {
      return {
        ...base,
        repetitions: previous.repetitions,
        intervalDays: previous.intervalDays,
        easeFactor: previous.easeFactor,
        lapses: previous.lapses,
        dueAt: previous.dueAt,
        lastReviewedAt: previous.lastReviewedAt,
        lastResult: previous.lastResult,
        timesSolved: previous.timesSolved,
        timesFailed: previous.timesFailed,
        createdAt: previous.createdAt,
        updatedAt: now,
      };
    }

    return {
      ...base,
      repetitions: 0,
      intervalDays: 0,
      easeFactor: INITIAL_EASE_FACTOR,
      lapses: 0,
      dueAt: now,
      lastReviewedAt: null,
      lastResult: null,
      timesSolved: 0,
      timesFailed: 0,
      createdAt: now,
      updatedAt: now,
    };
  });
}
