import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { cx } from '../../components/ui/cx';
import { SeverityBadge } from '../../components/ui/SeverityBadge';
import type { MoveEvalEntity } from '../../db/database';
import { useI18n } from '../../i18n';
import {
  TAG_LABELS,
  classificationMark,
  explainMistake,
  formatMoveLabel,
  isSevereClassification,
} from './review';
import styles from './Review.module.css';

export interface MistakeCardProps {
  move: MoveEvalEntity;
  selected?: boolean;
  onShowOnBoard: (move: MoveEvalEntity) => void;
}

export function MistakeCard({ move, selected = false, onShowOnBoard }: MistakeCardProps) {
  const { t } = useI18n();
  if (!isSevereClassification(move.classification)) return null;

  return (
    <article
      className={cx(styles.mistakeCard, selected && styles.mistakeCardSelected)}
      data-classification={move.classification}
    >
      <div className={styles.mistakeHead}>
        <SeverityBadge severity={move.classification} />
        <span className={styles.mistakeMove}>
          {formatMoveLabel(move)}
          {classificationMark(move.classification)}
        </span>
      </div>
      <p className={styles.explanation}>{explainMistake(move)}</p>
      {move.tags.length > 0 && (
        <div className={styles.tags}>
          {move.tags.map((tag) => (
            <Chip key={tag}>{TAG_LABELS[tag]}</Chip>
          ))}
        </div>
      )}
      <div className={styles.cardFooter}>
        <span className={styles.drop}>
          {t('review.card.lostWinChance', { drop: Math.round(move.winPercentDrop) })}
        </span>
        <Button variant="secondary" size="sm" onClick={() => onShowOnBoard(move)}>
          {t('review.card.showOnBoard')}
        </Button>
      </div>
    </article>
  );
}
