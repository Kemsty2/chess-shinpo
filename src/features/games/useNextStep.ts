import { useLiveQuery } from 'dexie-react-hooks';
import { listAnalyses } from '../../db/analysisRepositories';
import { getProfile, listLibraryGames } from '../../db/repositories';
import { pickNextStep, type NextStep } from './nextStep';

export async function loadNextStep(): Promise<NextStep> {
  const [profile, games, analyses] = await Promise.all([
    getProfile(),
    listLibraryGames(),
    listAnalyses(),
  ]);
  return pickNextStep({ hasProfile: profile !== null, games, analyses });
}

/** Live-computed next action so empty states always lead to the next real step. */
export function useNextStep(): NextStep | undefined {
  return useLiveQuery(async () => loadNextStep(), []);
}
