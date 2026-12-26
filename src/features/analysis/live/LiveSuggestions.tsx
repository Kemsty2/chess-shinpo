import { Chip } from '../../../components/ui/Chip';
import { ErrorState, Skeleton } from '../../../components/ui/Feedback';
import { formatEval, formatMoveLabel } from '../../review/review';
import { uciToSan } from '../fen';
import type { SideToMove } from '../summary';
import type { EngineEvaluation } from '../types';
import type { LivePositionStatus } from './liveChess';
import { describeEvaluation, describeMoveIdeas } from './liveIdeas';
import type { LiveAnalysisStatus } from './useLiveAnalysis';
import styles from './LiveAnalysis.module.css';

export interface LiveSuggestionsProps {
  fen: string;
  turn: SideToMove;
  moveNumber: number;
  status: LiveAnalysisStatus;
  evaluation: EngineEvaluation | null;
  error: string | null;
  depth: number;
  positionStatus: LivePositionStatus;
  onRetry: () => void;
}

export function LiveSuggestions({
  fen,
  turn,
  moveNumber,
  status,
  evaluation,
  error,
  depth,
  positionStatus,
  onRetry,
}: LiveSuggestionsProps) {
  if (status === 'analyzing') {
    return (
      <div className={styles.suggestionCard} role="status" aria-live="polite">
        <span className={styles.cardLabel}>Stockfish</span>
        <p className={styles.analyzingText}>Analyzing position at depth {depth}…</p>
        <Skeleton width="58%" height={24} />
        <Skeleton width="92%" height={12} />
      </div>
    );
  }

  if (status === 'error') {
    return (
      <ErrorState
        title="Engine unavailable"
        description={error ?? 'The engine could not analyze this position.'}
        retryLabel="Try again"
        onRetry={onRetry}
      />
    );
  }

  if (!evaluation) return null;

  const bestSan = evaluation.bestMove ? uciToSan(fen, evaluation.bestMove) : null;
  const bestLabel = bestSan ? formatMoveLabel({ color: turn, moveNumber, san: bestSan }) : null;
  const ideas = describeMoveIdeas(fen, evaluation.bestMove);

  return (
    <div className={styles.suggestionStack}>
      <div className={styles.bestMoveCard}>
        <span className={styles.cardLabel}>Best move</span>
        <p className={styles.bestMoveValue}>{bestLabel ?? 'No legal moves'}</p>
        <p className={styles.evalSummary}>
          <span className={styles.evalScore}>{formatEval(evaluation.score, turn)}</span>
          <span>{describeEvaluation(evaluation.score, turn)}</span>
          {evaluation.depth > 0 && (
            <span className={styles.depthMeta}>Depth {evaluation.depth}</span>
          )}
        </p>
        {ideas.length > 0 ? (
          <div className={styles.ideaBlock}>
            <span className={styles.cardLabel}>Ideas</span>
            <ul className={styles.ideaList} aria-label="Move ideas">
              {ideas.map((idea) => (
                <li key={idea.id}>
                  <Chip>{idea.label}</Chip>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          !positionStatus.isOver && (
            <div className={styles.ideaBlock}>
              <span className={styles.cardLabel}>Ideas</span>
              <p className={styles.quietText}>No immediate tactical motif — a quiet improvement.</p>
            </div>
          )
        )}
      </div>
      {positionStatus.isOver && (
        <p className={styles.terminalText}>
          The game is over at this position. Undo or reset to keep exploring.
        </p>
      )}
    </div>
  );
}
