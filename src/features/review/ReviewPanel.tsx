import { useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { EmptyState, ErrorState } from '../../components/ui/Feedback';
import { ArrowRightIcon, CheckIcon, PlayIcon } from '../../components/ui/icons';
import { Pill } from '../../components/ui/Pill';
import { ProgressBar } from '../../components/ui/ProgressBar';
import type { AnalysisEntity, MoveEvalEntity } from '../../db/database';
import { isCompleteAnalysis } from '../analysis/status';
import {
  ANALYSIS_DEPTH_DEEP,
  ANALYSIS_DEPTH_QUICK,
  DEFAULT_ANALYSIS_DEPTH,
  type MoveClassification,
} from '../analysis/types';
import type { ParsedGame } from '../games/pgn';
import { isPuzzleCandidate } from '../puzzles/generate';
import type { AnalysisRunState } from './useGameAnalysis';
import { EvalChart } from './EvalChart';
import { MistakeCard } from './MistakeCard';
import { formatAccuracy, getMistakeMoves, type SideToMove } from './review';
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
}

const DEPTH_OPTIONS = [
  {
    value: ANALYSIS_DEPTH_QUICK,
    label: `Quick · depth ${ANALYSIS_DEPTH_QUICK}`,
    hint: 'Balanced — most games finish in seconds.',
  },
  {
    value: ANALYSIS_DEPTH_DEEP,
    label: `Deep · depth ${ANALYSIS_DEPTH_DEEP}`,
    hint: 'Slower and sharper — best for key games.',
  },
] as const;

function mistakeCount(counts: Record<MoveClassification, number>): number {
  return counts.inaccuracy + counts.mistake;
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
}: ReviewPanelProps) {
  const [selectedDepth, setSelectedDepth] = useState(
    analysis?.depth ?? defaultDepth ?? DEFAULT_ANALYSIS_DEPTH,
  );
  const mistakes = useMemo(() => getMistakeMoves(moveEvals), [moveEvals]);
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
          <h2 className={styles.sectionTitle}>Analyze this game</h2>
          <p className={styles.ctaText}>
            Stockfish checks every move locally in your browser. You will get accuracy, an
            evaluation chart, and the mistakes worth reviewing.
          </p>
          <div className={styles.depthGroup} role="group" aria-label="Analysis depth">
            {DEPTH_OPTIONS.map((option) => (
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
            {DEPTH_OPTIONS.find((option) => option.value === selectedDepth)?.hint}
          </p>
          <Button variant="accent" iconLeft={<PlayIcon />} onClick={() => onAnalyze(selectedDepth)}>
            Analyze game
          </Button>
        </div>
      )}

      {runState.running && (
        <div className={styles.progressCard} aria-live="polite">
          <div className={styles.progressHead}>
            <span className={styles.sectionTitleSmall}>Analyzing game…</span>
            <span className={styles.mono}>
              {completedMoves} / {totalMoves}
            </span>
          </div>
          <ProgressBar value={progressPercent} tone="coral" label="Analysis progress" />
          <p className={styles.progressText}>
            {runState.cancelling
              ? 'Cancelling analysis…'
              : completedMoves > 0
                ? `Analyzing move ${completedMoves} of ${totalMoves} at depth ${runState.depth ?? selectedDepth}.`
                : `Preparing analysis at depth ${runState.depth ?? selectedDepth}…`}
          </p>
          <Button variant="secondary" size="sm" loading={runState.cancelling} onClick={onCancel}>
            Cancel analysis
          </Button>
        </div>
      )}

      {failed && !runState.running && (
        <ErrorState
          title="Analysis failed"
          description={
            runState.error ??
            analysis?.error ??
            'The engine could not finish this game. Check your connection and try again.'
          }
          retryLabel="Try again"
          onRetry={() => onAnalyze(retryDepth)}
        />
      )}

      {paused && analysis && (
        <div className={styles.ctaCard}>
          <h2 className={styles.sectionTitle}>Analysis paused</h2>
          <p className={styles.ctaText}>
            Analyzed {analysis.analyzedMoves} of {analysis.totalMoves} moves at depth{' '}
            {analysis.depth}. Resume to finish the review.
          </p>
          <ProgressBar value={progressPercent} tone="coral" label="Analysis progress" />
          <Button
            variant="accent"
            iconLeft={<PlayIcon />}
            onClick={() => onAnalyze(analysis.depth)}
          >
            Resume analysis
          </Button>
        </div>
      )}

      {complete && analysis && (
        <>
          <div className={styles.statsGrid} aria-label="Analysis summary">
            <div className={styles.stat}>
              <span className={styles.statLabel}>Accuracy</span>
              <span className={styles.statValue}>{formatAccuracy(analysis.accuracy)}</span>
            </div>
            <div className={styles.stat}>
              <span className={styles.statLabel}>Mistakes</span>
              <span className={styles.statValue}>{mistakeCount(analysis.counts)}</span>
            </div>
            <div className={styles.stat}>
              <span className={styles.statLabel}>Blunders</span>
              <span className={styles.statValue}>{analysis.counts.blunder}</span>
            </div>
          </div>
          <p className={styles.depthNote}>
            Depth {analysis.depth} · {analysis.counts.best} best · {analysis.counts.good} good ·{' '}
            {analysis.counts.inaccuracy} inaccuracies
          </p>
        </>
      )}

      {hasResults && (
        <EvalChart
          moves={moveEvals}
          totalMoves={parsed.moves.length}
          currentPly={currentPly}
          onSelectPly={onSelectPly}
        />
      )}

      {complete && mistakes.length === 0 && (
        <EmptyState
          icon={<CheckIcon />}
          title="Clean game — 0 mistakes"
          description="No inaccuracies, mistakes, or blunders at this depth. Review the moves or analyze at a deeper setting for a second look."
          action={
            <Button variant="secondary" size="sm" onClick={onOpenMoves}>
              Review moves
            </Button>
          }
        />
      )}

      {mistakes.length > 0 && (
        <div className={styles.mistakeSection}>
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle}>{complete ? 'Key mistakes' : 'Mistakes so far'}</h2>
            {mistakes.length > 3 && (
              <Button variant="ghost" size="sm" onClick={onOpenMistakes}>
                All {mistakes.length}
              </Button>
            )}
          </div>
          <div className={styles.cardList}>{mistakeCards}</div>
        </div>
      )}

      {complete && practiceCandidates.length > 0 && (
        <div className={styles.nextStepCard}>
          <h2 className={styles.sectionTitle}>Turn these mistakes into practice</h2>
          <p className={styles.ctaText}>
            {practiceCandidates.length === 1
              ? 'Your severe mistake from this game is now a scheduled puzzle in Practice, grouped by theme.'
              : `Your ${practiceCandidates.length} severe mistakes from this game are now scheduled puzzles in Practice, grouped by theme.`}
          </p>
          <div className={styles.nextStepActions}>
            <Button variant="accent" iconRight={<ArrowRightIcon />} onClick={onPractice}>
              Practice these mistakes
            </Button>
            <Button variant="secondary" onClick={onAnalyzeAnother}>
              Analyze another game
            </Button>
          </div>
        </div>
      )}

      {complete && practiceCandidates.length === 0 && (
        <div className={styles.nextStepActions}>
          <Button variant="secondary" onClick={onAnalyzeAnother}>
            Analyze another game
          </Button>
        </div>
      )}
    </div>
  );
}
