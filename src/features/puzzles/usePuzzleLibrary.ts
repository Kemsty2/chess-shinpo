import { useCallback, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { GameEntity, PuzzleEntity } from '../../db/database';
import { listAllGames } from '../../db/repositories';
import { listPuzzles, syncPuzzlesFromAnalyses } from '../../db/puzzleRepositories';
import { t } from '../../i18n';

export interface PuzzleLibrary {
  puzzles: PuzzleEntity[] | undefined;
  games: Map<string, GameEntity> | undefined;
  /** Timestamp captured with the live query snapshot, used for due checks. */
  now: number;
  loading: boolean;
  error: string | null;
  retry: () => void;
}

interface SyncState {
  attempt: number;
  ready: boolean;
  error: string | null;
}

/**
 * Backfills puzzles from any completed analyses on mount, then live-queries
 * the puzzle library and game metadata.
 */
export function usePuzzleLibrary(): PuzzleLibrary {
  const [attempt, setAttempt] = useState(0);
  const [sync, setSync] = useState<SyncState>({ attempt: 0, ready: false, error: null });

  useEffect(() => {
    let active = true;
    syncPuzzlesFromAnalyses()
      .then(() => {
        if (active) setSync({ attempt, ready: true, error: null });
      })
      .catch((error: unknown) => {
        if (active) {
          setSync({
            attempt,
            ready: true,
            error: error instanceof Error ? error.message : t('puzzles.errors.prepareFailed'),
          });
        }
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const currentSync = sync.attempt === attempt ? sync : { attempt, ready: false, error: null };

  const data = useLiveQuery(async () => {
    if (!currentSync.ready) return undefined;
    const [puzzles, games] = await Promise.all([listPuzzles(), listAllGames()]);
    return {
      puzzles,
      games: new Map(games.map((game) => [game.id, game])),
      now: Date.now(),
    };
  }, [currentSync.ready, attempt]);

  const retry = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  return {
    puzzles: data?.puzzles,
    games: data?.games,
    now: data?.now ?? 0,
    loading: !currentSync.ready || data === undefined,
    error: currentSync.error,
    retry,
  };
}
