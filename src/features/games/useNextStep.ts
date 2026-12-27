import { useLiveQuery } from 'dexie-react-hooks';
import { listAnalyses } from '../../db/analysisRepositories';
import { getProfile, listLibraryGames } from '../../db/repositories';
import { t } from '../../i18n';
import { pickNextStep, type NextStep } from './nextStep';

export async function loadNextStep(): Promise<NextStep> {
  const [profile, games, analyses] = await Promise.all([
    getProfile(),
    listLibraryGames(),
    listAnalyses(),
  ]);
  return pickNextStep({ hasProfile: profile !== null, games, analyses });
}

export interface NextStepState {
  step: NextStep | undefined;
  error: string | null;
}

/**
 * Live-computed next action for empty states. Pass `enabled = false` when the
 * empty state is not shown so Practice pages do not read the whole library
 * unnecessarily. Loading resolves to `step: undefined`; callers should hide
 * their next-step button until a step or error is available.
 */
export function useNextStep(enabled = true): NextStepState {
  const result = useLiveQuery(async () => {
    if (!enabled) return { step: undefined, error: null };
    try {
      return { step: await loadNextStep(), error: null };
    } catch (error) {
      console.error('Could not load next step:', error);
      return {
        step: undefined,
        error: error instanceof Error ? error.message : t('games.nextStep.error'),
      };
    }
  }, [enabled]);
  return result ?? { step: undefined, error: null };
}
