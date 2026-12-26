import { useEffect, useMemo, useRef } from 'react';
import { Button } from '../../components/ui/Button';
import { ProgressBar } from '../../components/ui/ProgressBar';
import type { AnalysisEntity, GameEntity } from '../../db/database';
import { formatBatchSummary } from '../analysis/batchSummary';
import { isAnalysisCompleteAtDepth } from '../analysis/status';
import {
  ANALYSIS_DEPTH_DEEP,
  ANALYSIS_DEPTH_QUICK,
  type ClassificationThresholds,
} from '../analysis/types';
import type { BatchAnalysisState } from '../analysis/useGameBatchAnalysis';
import styles from './BatchAnalysisPanel.module.css';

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

function depthLabel(depth: number): string {
  if (depth === ANALYSIS_DEPTH_QUICK) return `Quick · depth ${depth}`;
  if (depth === ANALYSIS_DEPTH_DEEP) return `Deep · depth ${depth}`;
  return `Depth ${depth}`;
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
): string {
  if (state.status === 'running') {
    const progress = state.progress;
    const total = progress?.total ?? 0;
    const processed = progress?.processed ?? 0;
    const active = activeGamesFor(progress);
    if (active.length > 1) {
      const positions = active.map((item) => item.index + 1).join(', ');
      return `Analyzing games ${positions} of ${total} in parallel.`;
    }
    if (active.length === 1) {
      const current = active[0]!;
      const currentGame = gameById.get(current.gameId);
      if (currentGame) {
        return `Analyzing game ${current.index + 1} of ${total}: vs. ${opponentName(currentGame)}.`;
      }
    }
    if (total > 0) {
      return `Batch analysis: ${processed} of ${total} ${total === 1 ? 'game' : 'games'} done.`;
    }
    return 'Preparing batch analysis.';
  }
  if (state.status === 'complete' && state.error === null && state.result) {
    const heading = state.result.interrupted ? 'Batch analysis stopped' : 'Batch analysis complete';
    return `${heading}. ${formatBatchSummary(state.result)}`;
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

  const liveMessage = liveMessageFor(state, gameById);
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
          ? `move ${single.completedMoves} of ${single.totalMoves} at depth ${activeDepth}`
          : `starting at depth ${activeDepth}`
        : `starting at depth ${activeDepth}`
      : '';
    const currentCopy = currentGame
      ? `Analyzing game ${single!.index + 1} of ${total}: vs. ${opponentName(currentGame)} — ${moveCopy}.`
      : active.length > 1
        ? `Analyzing ${active.length} games in parallel (${active.map((item) => item.index + 1).join(', ')} of ${total}) at depth ${activeDepth}.`
        : `Preparing batch at depth ${activeDepth}.`;

    return (
      <section className={styles.panel} aria-label="Batch analysis">
        {liveRegion}
        <div className={styles.head}>
          <h3 ref={titleRef} tabIndex={-1} className={styles.title}>
            Analyzing batch…
          </h3>
          <span className={styles.processed}>
            {processed} of {total} {total === 1 ? 'game' : 'games'} done
          </span>
        </div>
        <div className={styles.progressBody}>
          <ProgressBar value={percent} tone="coral" label="Batch analysis progress" />
          <p className={styles.progressCopy}>{currentCopy}</p>
          <p className={styles.counts}>
            Analyzed {counts.analyzed} · Skipped {counts.skipped} · Failed {counts.failed}
          </p>
        </div>
        <div className={styles.progressActions}>
          <Button variant="secondary" size="sm" loading={state.cancelling} onClick={onCancel}>
            {state.cancelling ? 'Cancelling…' : 'Cancel batch'}
          </Button>
        </div>
      </section>
    );
  }

  if (state.status === 'complete') {
    if (state.error !== null || state.result === null) {
      return (
        <section className={styles.panel} aria-label="Batch analysis">
          {liveRegion}
          <div className={styles.head}>
            <h3 ref={titleRef} tabIndex={-1} className={styles.title}>
              Batch analysis failed
            </h3>
            <Button variant="ghost" size="sm" onClick={onDismiss}>
              Done
            </Button>
          </div>
          <p className={styles.error} role="alert">
            {state.error ?? 'The batch could not be completed.'}
          </p>
        </section>
      );
    }

    const { result } = state;
    const failedResults = result.results.filter((item) => item.status === 'failed');
    return (
      <section className={styles.panel} aria-label="Batch analysis">
        {liveRegion}
        <div className={styles.head}>
          <h3 ref={titleRef} tabIndex={-1} className={styles.title}>
            {result.interrupted ? 'Batch analysis stopped' : 'Batch analysis complete'}
          </h3>
          <Button variant="secondary" size="sm" onClick={onDismiss}>
            Done
          </Button>
        </div>
        <p className={styles.summary}>{formatBatchSummary(result)}</p>
        {failedResults.length > 0 && (
          <div className={styles.failures}>
            <h4 className={styles.failuresTitle}>Failed games</h4>
            <ul className={styles.failureList}>
              {failedResults.map((item) => {
                const game = gameById.get(item.gameId);
                const label = game ? `vs. ${opponentName(game)}` : item.gameId;
                return (
                  <li key={item.gameId} className={styles.failureItem}>
                    {label} — {item.error ?? 'Analysis failed.'}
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
    <section className={styles.panel} aria-label="Batch analysis">
      {liveRegion}
      <div className={styles.head}>
        <div>
          <h3 ref={titleRef} tabIndex={-1} className={styles.title}>
            Batch analyze
          </h3>
          <p className={styles.description}>
            Select games below, then analyze them one at a time. Progress saves after every move, so
            you can stop and resume.
          </p>
        </div>
      </div>
      <div className={styles.quickSelects}>
        <Button
          variant="secondary"
          size="sm"
          disabled={pageGames.length === 0}
          onClick={() => onSelectGames(pageGames.map((game) => game.id))}
        >
          Select this page
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={unanalyzedIds.length === 0}
          onClick={() => onSelectGames(unanalyzedIds)}
        >
          Select unanalyzed ({unanalyzedIds.length})
        </Button>
        <Button variant="ghost" size="sm" disabled={selectedCount === 0} onClick={onClearSelection}>
          Clear selection
        </Button>
      </div>
      <div className={styles.actions}>
        <label className={styles.depthField} htmlFor="batch-analysis-depth">
          <span className={styles.depthLabel}>Analysis depth</span>
          <select
            id="batch-analysis-depth"
            className={styles.depthSelect}
            value={depth}
            onChange={(event) => onDepthChange(Number(event.target.value))}
          >
            {depthChoices.map((value) => (
              <option key={value} value={value}>
                {depthLabel(value)}
              </option>
            ))}
          </select>
        </label>
        <span className={styles.selectedCount}>
          {selectedCount} {selectedCount === 1 ? 'game' : 'games'} selected
        </span>
        <Button variant="accent" onClick={onStart} disabled={selectedCount === 0}>
          {selectedCount > 0
            ? `Analyze ${selectedCount} ${selectedCount === 1 ? 'game' : 'games'}`
            : 'Analyze games'}
        </Button>
      </div>
      <p className={styles.hint}>
        Games already analyzed at the selected depth are skipped. Use a deeper depth to re-analyze
        Quick games.
      </p>
    </section>
  );
}
