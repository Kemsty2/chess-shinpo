import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ChessShinpoDB } from '../../db/database';
import { makeCoachLesson, makeGeneratedPuzzle, makePuzzleEvent } from '../../test/fixtures/puzzles';
import {
  deleteCoachLesson,
  getCoachLesson,
  listCoachLessons,
  listLessonPuzzles,
} from './coachRepositories';

let db: ChessShinpoDB;

beforeEach(() => {
  db = new ChessShinpoDB(`coach-repo-${Math.random().toString(36).slice(2)}`);
});

afterEach(async () => {
  await db.delete();
});

describe('coachRepositories', () => {
  it('lists lessons newest first, reads one and lists its puzzles', async () => {
    await db.coachLessons.bulkPut([
      makeCoachLesson({ id: 'old', createdAt: 1000 }),
      makeCoachLesson({ id: 'new', createdAt: 2000 }),
    ]);
    await db.puzzles.bulkPut([
      makeGeneratedPuzzle({ id: 'generated:b', lessonId: 'new' }),
      makeGeneratedPuzzle({ id: 'generated:a', lessonId: 'new', fen: '8/8/8/8/8/8/8/8 w - - 0 1' }),
      makeGeneratedPuzzle({ id: 'generated:other', lessonId: 'old' }),
    ]);

    expect(await listCoachLessons(db)).toEqual([
      expect.objectContaining({ id: 'new' }),
      expect.objectContaining({ id: 'old' }),
    ]);
    expect(await getCoachLesson('new', db)).toMatchObject({ id: 'new' });
    expect(await getCoachLesson('missing', db)).toBeNull();
    expect((await listLessonPuzzles('new', db)).map((puzzle) => puzzle.id)).toEqual([
      'generated:a',
      'generated:b',
    ]);
  });

  it('deletes a lesson with its puzzles and review events', async () => {
    await db.coachLessons.put(makeCoachLesson({ id: 'coach:lesson-1' }));
    await db.puzzles.bulkPut([
      makeGeneratedPuzzle({ id: 'generated:1', lessonId: 'coach:lesson-1' }),
      makeGeneratedPuzzle({ id: 'game:1', lessonId: 'coach:lesson-2', origin: 'game' }),
    ]);
    await db.reviewEvents.add(
      makePuzzleEvent({ id: undefined, puzzleId: 'generated:1', gameId: 'generated' }),
    );

    await deleteCoachLesson('coach:lesson-1', db);
    expect(await db.coachLessons.count()).toBe(0);
    expect(await db.puzzles.count()).toBe(1);
    expect(await db.reviewEvents.count()).toBe(0);
  });
});
