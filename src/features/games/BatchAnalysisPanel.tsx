import { useEffect, useMemo, useRef } from 'react';
import { Button } from '../../components/ui/Button';
import { ProgressBar } from '../../components/ui/ProgressBar';
import type { AnalysisEntity, GameEntity } from '../../db/database';
import { useI18n, type TranslationKey, type TranslationParams } from '../../i18n';
import { formatBatchSummary } from '../analysis/batchSummary';
import { isAnalysisCompleteAtDepth } from '../analysis/status';
import {
  ANALYSIS_DEPTH_DEEP,
  ANALYSIS_DEPTH_QUICK,
  type ClassificationThresholds,
} from '../analysis/types';
import type { BatchAnalysisState } from '../analysis/useGameBatchAnalysis';
import styles from './BatchAnalysisPanel.module.css';

type Translate = (key: TranslationKey, params?: TranslationParams) => string;

export interface BatchAnalysisPanelProps {
  games: readonly GameEntity[];
  matchingGames: readonly GameEntity[];
  pageGames: readonly GameEntity[];
  analysesById: ReadonlyMap<string, AnalysisEntity>;
  selectedIds: ReadonlySet<string>;
  depth: number;
  depthChoices: readonly number[];
  thresholds: ClassificationThresholds;
  state: BatchAnalysisState;
  onDepthChange: (depth: number) => void;
  onSelectGames: (gameIds: readonly string[]) => void;
  onClearSelection: () => void;
  onStart: () => void;
  onCancel: () => void;
  onDismiss: () => void;
}

function depthLabel(depth: number, t: Translate): string {
  if (depth === ANALYSIS_DEPTH_QUICK) return t('games.batch.depth.quick', { depth });
  if (depth === ANALYSIS_DEPTH_DEEP) return t('games.batch.depth.deep', { depth });
  return t('games.batch.depth.plain', { depth });
}

function opponentName(game: GameEntity): string {
  return game.userColor === 'white' ? game.black.username : game.white.username;
}

function countResults(state: BatchAnalysisState): {
  analyzed: number;
  skipped: number;
  failed: number;
} {
  const results = state.progress?.results ?? [];
  let analyzed = 0;
  let skipped = 0;
  let failed = 0;
  for (const result of results) {
    if (result.status === 'analyzed') analyzed += 1;
    else if (result.status === 'skipped') skipped += 1;
    else if (result.status === 'failed') failed += 1;
  }
  return { analyzed, skipped, failed };
}

function activeGamesFor(progress: BatchAnalysisState['progress']) {
  if (!progress) return [];
  if (progress.active.length > 0) return progress.active;
  if (progress.currentGameId === null) return [];
  return [
    {
      gameId: progress.currentGameId,
      index: progress.currentIndex ?? progress.processed,
      completedMoves: progress.currentCompletedMoves,
      totalMoves: progress.currentTotalMoves,
    },
  ];
}

function liveMessageFor(
  state: BatchAnalysisState,
  gameById: ReadonlyMap<string, GameEntity>,
  t: Translate,
): string {
  if (state.status === 'running') {
    const progress = state.progress;
    const total = progress?.total ?? 0;
    const processed = progress?.processed ?? 0;
    const active = activeGamesFor(progress);
    if (active.length > 1) {
      const positions = active.map((item) => item.index + 1).join(', ');
      return t('games.batch.live.parallelGames', { positions, total });
    }
    if (active.length === 1) {
      const current = active[0]!;
      const currentGame = gameById.get(current.gameId);
      if (currentGame) {
        return t('games.batch.live.analyzingGame', {
          index: current.index + 1,
          total,
          opponent: opponentName(currentGame),
        });
      }
    }
    if (total > 0) {
      return t('games.batch.live.done', { processed, total, count: total });
    }
    return t('games.batch.live.preparing');
  }
  if (state.status === 'complete' && state.error === null && state.result) {
    const headingKey = state.result.interrupted
      ? 'games.batch.status.stopped'
      : 'games.batch.status.complete';
    return `${t(headingKey)}. ${formatBatchSummary(state.result)}`;
  }
  return '';
}

export function BatchAnalysisPanel({
  games,
  matchingGames,
  pageGames,
  analysesById,
  selectedIds,
  depth,
  depthChoices,
  thresholds,
  state,
  onDepthChange,
  onSelectGames,
  onClearSelection,
  onStart,
  onCancel,
  onDismiss,
}: BatchAnalysisPanelProps) {
  const { t } = useI18n();
  const gameById = useMemo(() => new Map(games.map((game) => [game.id, game])), [games]);
  const unanalyzedIds = useMemo(
    () =>
      matchingGames
        .filter((game) => !isAnalysisCompleteAtDepth(analysesById.get(game.id), depth, thresholds))
        .map((game) => game.id),
    [analysesById, depth, matchingGames, thresholds],
  );
  const titleRef = useRef<HTMLHeadingElement>(null);
  const previousStatus = useRef(state.status);

  useEffect(() => {
    if (previousStatus.current === state.status) return;
    previousStatus.current = state.status;
    titleRef.current?.focus();
  }, [state.status]);

  const liveMessage = liveMessageFor(state, gameById, t);
  const liveRegion = (
    <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
      {liveMessage}
    </p>
  );

  if (state.status === 'running') {
    const progress = state.progress;
    const total = progress?.total ?? 0;
    const processed = progress?.processed ?? 0;
    const active = activeGamesFor(progress);
    const activeFraction = active.reduce((sum, item) => {
      const fraction = item.totalMoves > 0 ? Math.min(1, item.completedMoves / item.totalMoves) : 0;
      return sum + fraction;
    }, 0);
    const percent = total > 0 ? Math.min(100, ((processed + activeFraction) / total) * 100) : 0;
    const counts = countResults(state);
    const activeDepth = state.depth ?? depth;
    const single = active.length === 1 ? active[0] : undefined;
    const currentGame = single ? gameById.get(single.gameId) : undefined;
    const moveCopy = single
      ? single.totalMoves > 0
        ? single.completedMoves > 0
          ? t('games.batch.moveProgress', {
              completed: single.completedMoves,
              total: single.totalMoves,
              depth: activeDepth,
            })
          : t('games.batch.startingAtDepth', { depth: activeDepth })
        : t('games.batch.startingAtDepth', { depth: activeDepth })
      : '';
    const currentCopy = currentGame
      ? t('games.batch.current', {
          index: single!.index + 1,
          total,
          opponent: opponentName(currentGame),
          moves: moveCopy,
        })
      : active.length > 1
        ? t('games.batch.parallel', {
            count: active.length,
            positions: active.map((item) => item.index + 1).join(', '),
            total,
            depth: activeDepth,
          })
        : t('games.batch.preparingDepth', { depth: activeDepth });

    return (
      <section className={styles.panel} aria-label={t('games.batch.sectionLabel')}>
        {liveRegion}
        <div className={styles.head}>
          <h3 ref={titleRef} tabIndex={-1} className={styles.title}>
            {t('games.batch.analyzingTitle')}
          </h3>
          <span className={styles.processed}>
            {t('games.batch.processed', { processed, total, count: total })}
          </span>
        </div>
        <div className={styles.progressBody}>
          <ProgressBar value={percent} tone="coral" label={t('games.batch.progressLabel')} />
          <p className={styles.progressCopy}>{currentCopy}</p>
          <p className={styles.counts}>
            {t('games.batch.counts', {
              analyzed: counts.analyzed,
              skipped: counts.skipped,
              failed: counts.failed,
            })}
          </p>
        </div>
        <div className={styles.progressActions}>
          <Button variant="secondary" size="sm" loading={state.cancelling} onClick={onCancel}>
            {state.cancelling ? t('games.common.cancelling') : t('games.batch.cancel')}
          </Button>
        </div>
      </section>
    );
  }

  if (state.status === 'complete') {
    if (state.error !== null || state.result === null) {
      return (
        <section className={styles.panel} aria-label={t('games.batch.sectionLabel')}>
          {liveRegion}
          <div className={styles.head}>
            <h3 ref={titleRef} tabIndex={-1} className={styles.title}>
              {t('games.batch.status.failed')}
            </h3>
            <Button variant="ghost" size="sm" onClick={onDismiss}>
              {t('games.batch.done')}
            </Button>
          </div>
          <p className={styles.error} role="alert">
            {state.error ?? t('games.batch.failedFallback')}
          </p>
        </section>
      );
    }

    const { result } = state;
    const failedResults = result.results.filter((item) => item.status === 'failed');
    return (
      <section className={styles.panel} aria-label={t('games.batch.sectionLabel')}>
        {liveRegion}
        <div className={styles.head}>
          <h3 ref={titleRef} tabIndex={-1} className={styles.title}>
            {result.interrupted
              ? t('games.batch.status.stopped')
              : t('games.batch.status.complete')}
          </h3>
          <Button variant="secondary" size="sm" onClick={onDismiss}>
            {t('games.batch.done')}
          </Button>
        </div>
        <p className={styles.summary}>{formatBatchSummary(result)}</p>
        {failedResults.length > 0 && (
          <div className={styles.failures}>
            <h4 className={styles.failuresTitle}>{t('games.batch.failedGames')}</h4>
            <ul className={styles.failureList}>
              {failedResults.map((item) => {
                const game = gameById.get(item.gameId);
                const label = game
                  ? t('games.common.vs', { opponent: opponentName(game) })
                  : item.gameId;
                return (
                  <li key={item.gameId} className={styles.failureItem}>
                    {t('games.batch.failureLine', {
                      label,
                      error: item.error ?? t('common.engineErrors.analysisFailed'),
                    })}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
    );
  }

  const selectedCount = selectedIds.size;
  return (
    <section className={styles.panel} aria-label={t('games.batch.sectionLabel')}>
      {liveRegion}
      <div className={styles.head}>
        <div>
          <h3 ref={titleRef} tabIndex={-1} className={styles.title}>
            {t('games.batch.title')}
          </h3>
          <p className={styles.description}>{t('games.batch.description')}</p>
        </div>
      </div>
      <div className={styles.quickSelects}>
        <Button
          variant="secondary"
          size="sm"
          disabled={pageGames.length === 0}
          onClick={() => onSelectGames(pageGames.map((game) => game.id))}
        >
          {t('games.batch.selectThisPage')}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={unanalyzedIds.length === 0}
          onClick={() => onSelectGames(unanalyzedIds)}
        >
          {t('games.batch.selectUnanalyzed', { count: unanalyzedIds.length })}
        </Button>
        <Button variant="ghost" size="sm" disabled={selectedCount === 0} onClick={onClearSelection}>
          {t('games.batch.clearSelection')}
        </Button>
      </div>
      <div className={styles.actions}>
        <label className={styles.depthField} htmlFor="batch-analysis-depth">
          <span className={styles.depthLabel}>{t('games.batch.analysisDepth')}</span>
          <select
            id="batch-analysis-depth"
            className={styles.depthSelect}
            value={depth}
            onChange={(event) => onDepthChange(Number(event.target.value))}
          >
            {depthChoices.map((value) => (
              <option key={value} value={value}>
                {depthLabel(value, t)}
              </option>
            ))}
          </select>
        </label>
        <span className={styles.selectedCount}>
          {t('games.batch.selectedCount', { count: selectedCount })}
        </span>
        <Button variant="accent" onClick={onStart} disabled={selectedCount === 0}>
          {selectedCount > 0
            ? t('games.batch.analyzeSelected', { count: selectedCount })
            : t('games.batch.analyzeGames')}
        </Button>
      </div>
      <p className={styles.hint}>{t('games.batch.hint')}</p>
    </section>
  );
}
