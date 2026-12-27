import { useMemo, useState, type ReactNode } from 'react';
import { Button } from '../../components/ui/Button';
import { EmptyState, ErrorState } from '../../components/ui/Feedback';
import { ArrowRightIcon, CheckIcon, PlayIcon } from '../../components/ui/icons';
import { Pill } from '../../components/ui/Pill';
import { ProgressBar } from '../../components/ui/ProgressBar';
import type { AnalysisEntity, MoveEvalEntity } from '../../db/database';
import { useI18n, type TranslationKey } from '../../i18n';
import { isCompleteAnalysis } from '../analysis/status';
import {
  ANALYSIS_DEPTH_DEEP,
  ANALYSIS_DEPTH_QUICK,
  DEFAULT_ANALYSIS_DEPTH,
  MOVE_CLASSIFICATIONS,
  type MoveClassification,
} from '../analysis/types';

import type { ParsedGame } from '../games/pgn';
import { isPuzzleCandidate } from '../puzzles/generate';
import type { AnalysisRunState } from './useGameAnalysis';
import { EvalChart } from './EvalChart';
import { MistakeCard } from './MistakeCard';
import { formatAccuracy, getMistakeMoves, summarizeMovesForSide, type SideToMove } from './review';
import styles from './Review.module.css';

export interface ReviewPanelProps {
  parsed: ParsedGame;
  /** Side the user played; only user severe moves with a different best move become puzzles. */
  userColor: SideToMove;
  analysis: AnalysisEntity | null;
  moveEvals: MoveEvalEntity[];
  runState: AnalysisRunState;
  currentPly: number;
  onSelectPly: (ply: number) => void;
  onAnalyze: (depth: number) => void;
  onCancel: () => void;
  onOpenMistakes: () => void;
  onOpenMoves: () => void;
  onPractice: () => void;
  onAnalyzeAnother: () => void;
  defaultDepth?: number;
  /** Optional AI puzzle generation card rendered once analysis completes. */
  aiPuzzles?: ReactNode;
}

const BREAKDOWN_KEYS: Record<MoveClassification, TranslationKey> = {
  brilliant: 'review.breakdown.brilliant',
  great: 'review.breakdown.great',
  tricky: 'review.breakdown.tricky',
  best: 'review.breakdown.best',
  excellent: 'review.breakdown.excellent',
  good: 'review.breakdown.good',
  book: 'review.breakdown.book',
  inaccuracy: 'review.breakdown.inaccuracy',
  mistake: 'review.breakdown.mistake',
  miss: 'review.breakdown.miss',
  blunder: 'review.breakdown.blunder',
};

function mistakeCount(counts: Record<MoveClassification, number>): number {
  return counts.inaccuracy + counts.mistake + counts.miss;
}

export function ReviewPanel({
  parsed,
  userColor,
  analysis,
  moveEvals,
  runState,
  currentPly,
  onSelectPly,
  onAnalyze,
  onCancel,
  onOpenMistakes,
  onOpenMoves,
  onPractice,
  onAnalyzeAnother,
  defaultDepth,
  aiPuzzles,
}: ReviewPanelProps) {
  const { t } = useI18n();
  const [selectedDepth, setSelectedDepth] = useState(
    analysis?.depth ?? defaultDepth ?? DEFAULT_ANALYSIS_DEPTH,
  );
  const depthOptions = [
    {
      value: ANALYSIS_DEPTH_QUICK,
      label: t('review.depth.quickLabel', { depth: ANALYSIS_DEPTH_QUICK }),
      hint: t('review.depth.quickHint'),
    },
    {
      value: ANALYSIS_DEPTH_DEEP,
      label: t('review.depth.deepLabel', { depth: ANALYSIS_DEPTH_DEEP }),
      hint: t('review.depth.deepHint'),
    },
  ] as const;
  const userSummary = useMemo(() => {
    if (moveEvals.length > 0) return summarizeMovesForSide(moveEvals, userColor);
    if (analysis) {
      return {
        moves: 0,
        counts: analysis.counts,
        accuracy: analysis.accuracy,
        averageCpLoss: analysis.averageCpLoss,
      };
    }
    return summarizeMovesForSide([], userColor);
  }, [analysis, moveEvals, userColor]);
  const mistakes = useMemo(() => getMistakeMoves(moveEvals, userColor), [moveEvals, userColor]);
  const practiceCandidates = useMemo(
    () => moveEvals.filter((move) => isPuzzleCandidate(move, userColor)),
    [moveEvals, userColor],
  );
  const topMistakes = useMemo(
    () => [...mistakes].sort((a, b) => b.winPercentDrop - a.winPercentDrop).slice(0, 3),
    [mistakes],
  );

  const complete = isCompleteAnalysis(analysis, parsed.moves.length);
  const failed = !runState.running && (runState.error !== null || analysis?.status === 'failed');
  const paused = !runState.running && !complete && !failed && analysis !== null;
  const hasResults = moveEvals.length > 0 && parsed.moves.length > 0;
  const retryDepth = analysis?.depth ?? runState.depth ?? selectedDepth;

  const completedMoves =
    runState.progress?.completedMoves ?? (analysis ? analysis.analyzedMoves : 0);
  const totalMoves = runState.progress?.totalMoves ?? parsed.moves.length;
  const progressPercent = totalMoves > 0 ? (completedMoves / totalMoves) * 100 : 0;

  const classificationBreakdown = MOVE_CLASSIFICATIONS.map((classification) => ({
    classification,
    label: t(BREAKDOWN_KEYS[classification], { count: userSummary.counts[classification] }),
  }));

  const mistakeCards = topMistakes.map((move) => (
    <MistakeCard
      key={move.ply}
      move={move}
      selected={currentPly === move.ply}
      onShowOnBoard={(entry) => onSelectPly(entry.ply)}
    />
  ));

  return (
    <div className={styles.reviewPanel}>
      {!runState.running && !complete && !failed && analysis === null && (
        <div className={styles.ctaCard}>
          <h2 className={styles.sectionTitle}>{t('review.cta.title')}</h2>
          <p className={styles.ctaText}>{t('review.cta.body')}</p>
          <div className={styles.depthGroup} role="group" aria-label={t('review.depth.groupLabel')}>
            {depthOptions.map((option) => (
              <Pill
                key={option.value}
                active={selectedDepth === option.value}
                onClick={() => setSelectedDepth(option.value)}
              >
                {option.label}
              </Pill>
            ))}
          </div>
          <p className={styles.depthHint}>
            {depthOptions.find((option) => option.value === selectedDepth)?.hint}
          </p>
          <Button variant="accent" iconLeft={<PlayIcon />} onClick={() => onAnalyze(selectedDepth)}>
            {t('review.cta.analyze')}
          </Button>
        </div>
      )}

      {runState.running && (
        <div className={styles.progressCard} aria-live="polite">
          <div className={styles.progressHead}>
            <span className={styles.sectionTitleSmall}>{t('review.progress.title')}</span>
            <span className={styles.mono}>
              {completedMoves} / {totalMoves}
            </span>
          </div>
          <ProgressBar value={progressPercent} tone="coral" label={t('review.progress.label')} />
          <p className={styles.progressText}>
            {runState.cancelling
              ? t('review.progress.cancelling')
              : completedMoves > 0
                ? t('review.progress.analyzingMove', {
                    completed: completedMoves,
                    total: totalMoves,
                    depth: runState.depth ?? selectedDepth,
                  })
                : t('review.progress.preparing', { depth: runState.depth ?? selectedDepth })}
          </p>
          <Button variant="secondary" size="sm" loading={runState.cancelling} onClick={onCancel}>
            {t('review.progress.cancel')}
          </Button>
        </div>
      )}

      {failed && !runState.running && (
        <ErrorState
          title={t('review.error.title')}
          description={runState.error ?? analysis?.error ?? t('review.error.description')}
          retryLabel={t('review.error.retry')}
          onRetry={() => onAnalyze(retryDepth)}
        />
      )}

      {paused && analysis && (
        <div className={styles.ctaCard}>
          <h2 className={styles.sectionTitle}>{t('review.paused.title')}</h2>
          <p className={styles.ctaText}>
            {t('review.paused.body', {
              analyzed: analysis.analyzedMoves,
              total: analysis.totalMoves,
              depth: analysis.depth,
            })}
          </p>
          <ProgressBar value={progressPercent} tone="coral" label={t('review.progress.label')} />
          <Button
            variant="accent"
            iconLeft={<PlayIcon />}
            onClick={() => onAnalyze(analysis.depth)}
          >
            {t('review.cta.resume')}
          </Button>
        </div>
      )}

      {complete && analysis && (
        <>
          <div className={styles.statsGrid} aria-label={t('review.stats.summaryLabel')}>
            <div className={styles.stat}>
              <span className={styles.statLabel}>{t('review.stats.accuracy')}</span>
              <span className={styles.statValue}>{formatAccuracy(userSummary.accuracy)}</span>
            </div>
            <div className={styles.stat}>
              <span className={styles.statLabel}>{t('review.stats.mistakes')}</span>
              <span className={styles.statValue}>{mistakeCount(userSummary.counts)}</span>
            </div>
            <div className={styles.stat}>
              <span className={styles.statLabel}>{t('review.stats.blunders')}</span>
              <span className={styles.statValue}>{userSummary.counts.blunder}</span>
            </div>
          </div>
          <div className={styles.movesBreakdown}>
            <p className={styles.depthNote}>
              {t('review.stats.movesAtDepthLabel', { depth: analysis.depth })}
            </p>
            <ul className={styles.breakdownList} aria-label={t('review.stats.breakdownLabel')}>
              {classificationBreakdown.map(({ classification, label }) => (
                <li key={classification} className={styles.breakdownChip}>
                  {label}
                </li>
              ))}
            </ul>
          </div>
        </>
      )}

      {hasResults && (
        <EvalChart
          moves={moveEvals}
          totalMoves={parsed.moves.length}
          currentPly={currentPly}
          userColor={userColor}
          onSelectPly={onSelectPly}
        />
      )}

      {complete && mistakes.length === 0 && (
        <EmptyState
          icon={<CheckIcon />}
          title={t('review.empty.title')}
          description={t('review.empty.description')}
          action={
            <Button variant="secondary" size="sm" onClick={onOpenMoves}>
              {t('review.empty.action')}
            </Button>
          }
        />
      )}

      {mistakes.length > 0 && (
        <div className={styles.mistakeSection}>
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle}>
              {complete ? t('review.mistakes.keyTitle') : t('review.mistakes.soFarTitle')}
            </h2>
            {mistakes.length > 3 && (
              <Button variant="ghost" size="sm" onClick={onOpenMistakes}>
                {t('review.mistakes.all', { count: mistakes.length })}
              </Button>
            )}
          </div>
          <div className={styles.cardList}>{mistakeCards}</div>
        </div>
      )}

      {complete && aiPuzzles}

      {complete && practiceCandidates.length > 0 && (
        <div className={styles.nextStepCard}>
          <h2 className={styles.sectionTitle}>{t('review.practice.title')}</h2>
          <p className={styles.ctaText}>
            {t('review.practice.body', { count: practiceCandidates.length })}
          </p>
          <div className={styles.nextStepActions}>
            <Button variant="accent" iconRight={<ArrowRightIcon />} onClick={onPractice}>
              {t('review.practice.action')}
            </Button>
            <Button variant="secondary" onClick={onAnalyzeAnother}>
              {t('review.cta.analyzeAnother')}
            </Button>
          </div>
        </div>
      )}

      {complete && practiceCandidates.length === 0 && (
        <div className={styles.nextStepActions}>
          <Button variant="secondary" onClick={onAnalyzeAnother}>
            {t('review.cta.analyzeAnother')}
          </Button>
        </div>
      )}
    </div>
  );
}
