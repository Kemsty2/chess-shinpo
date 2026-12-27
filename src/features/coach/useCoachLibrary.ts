import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import type { CoachLessonEntity } from '../../db/database';
import { t } from '../../i18n';
import { listCoachLessons } from './coachRepositories';
import { buildWeaknessProfile } from './weaknessProfile';
import type { WeaknessProfile } from './types';

export interface CoachLibrary {
  profile: WeaknessProfile | undefined;
  lessons: CoachLessonEntity[] | undefined;
  loading: boolean;
  error: string | null;
}

interface CoachQueryResult {
  profile: WeaknessProfile | undefined;
  lessons: CoachLessonEntity[] | undefined;
  error: string | null;
}

/** Live weakness profile and generated lessons derived from local data. */
export function useCoachLibrary(): CoachLibrary {
  const result = useLiveQuery<CoachQueryResult>(async () => {
    try {
      const [games, analyses, moveEvals, lessons] = await Promise.all([
        db.games.toArray(),
        db.analyses.toArray(),
        db.moveEvals.toArray(),
        listCoachLessons(),
      ]);
      return {
        profile: buildWeaknessProfile({ games, analyses, moveEvals }),
        lessons,
        error: null,
      };
    } catch (error) {
      return {
        profile: undefined,
        lessons: undefined,
        error: error instanceof Error ? error.message : t('coach.errors.request_failed'),
      };
    }
  }, []);
  return {
    profile: result?.profile,
    lessons: result?.lessons,
    loading: result === undefined,
    error: result?.error ?? null,
  };
}
