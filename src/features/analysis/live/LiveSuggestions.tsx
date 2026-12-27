import { Chip } from '../../../components/ui/Chip';
import { ErrorState, Skeleton } from '../../../components/ui/Feedback';
import { useI18n } from '../../../i18n';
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
  const { t } = useI18n();

  if (status === 'analyzing') {
    return (
      <div className={styles.suggestionCard} role="status" aria-live="polite">
        <span className={styles.cardLabel}>Stockfish</span>
        <p className={styles.analyzingText}>{t('review.live.analyzingPosition', { depth })}</p>
        <Skeleton width="58%" height={24} />
        <Skeleton width="92%" height={12} />
      </div>
    );
  }

  if (status === 'error') {
    return (
      <ErrorState
        title={t('review.live.engineUnavailable')}
        description={error ?? t('review.live.engineCouldNotAnalyze')}
        retryLabel={t('review.error.retry')}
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
        <span className={styles.cardLabel}>{t('review.live.bestMove')}</span>
        <p className={styles.bestMoveValue}>{bestLabel ?? t('review.live.noLegalMoves')}</p>
        <p className={styles.evalSummary}>
          <span className={styles.evalScore}>{formatEval(evaluation.score, turn)}</span>
          <span>{describeEvaluation(evaluation.score, turn)}</span>
          {evaluation.depth > 0 && (
            <span className={styles.depthMeta}>
              {t('review.live.depthMeta', { depth: evaluation.depth })}
            </span>
          )}
        </p>
        {ideas.length > 0 ? (
          <div className={styles.ideaBlock}>
            <span className={styles.cardLabel}>{t('review.live.ideas')}</span>
            <ul className={styles.ideaList} aria-label={t('review.live.moveIdeas')}>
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
              <span className={styles.cardLabel}>{t('review.live.ideas')}</span>
              <p className={styles.quietText}>{t('review.live.quietPosition')}</p>
            </div>
          )
        )}
      </div>
      {positionStatus.isOver && <p className={styles.terminalText}>{t('review.live.gameOver')}</p>}
    </div>
  );
}
