import {
  db as defaultDb,
  type ChessShinpoDB,
  type CoachLessonEntity,
  type PuzzleEntity,
} from '../../db/database';

export async function listCoachLessons(
  db: ChessShinpoDB = defaultDb,
): Promise<CoachLessonEntity[]> {
  const lessons = await db.coachLessons.toArray();
  return [...lessons].sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
}

/** Lessons generated from one analyzed game, newest first. */
export async function listGameCoachLessons(
  gameId: string,
  db: ChessShinpoDB = defaultDb,
): Promise<CoachLessonEntity[]> {
  const lessons = await db.coachLessons.toArray();
  return lessons
    .filter((lesson) => lesson.gameId === gameId)
    .sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
}

export async function getCoachLesson(
  id: string,
  db: ChessShinpoDB = defaultDb,
): Promise<CoachLessonEntity | null> {
  return (await db.coachLessons.get(id)) ?? null;
}

export async function listLessonPuzzles(
  lessonId: string,
  db: ChessShinpoDB = defaultDb,
): Promise<PuzzleEntity[]> {
  const puzzles = await db.puzzles.where('lessonId').equals(lessonId).toArray();
  return [...puzzles].sort((a, b) => a.id.localeCompare(b.id));
}

export async function deleteCoachLesson(id: string, db: ChessShinpoDB = defaultDb): Promise<void> {
  await db.transaction('rw', db.puzzles, db.reviewEvents, db.coachLessons, async () => {
    const puzzles = await db.puzzles.where('lessonId').equals(id).toArray();
    const puzzleIds = puzzles.map((puzzle) => puzzle.id);
    if (puzzleIds.length > 0) {
      await db.puzzles.bulkDelete(puzzleIds);
      await db.reviewEvents.where('puzzleId').anyOf(puzzleIds).delete();
    }
    await db.coachLessons.delete(id);
  });
}
