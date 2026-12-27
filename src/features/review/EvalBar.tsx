import type { CSSProperties } from 'react';
import { cx } from '../../components/ui/cx';
import { useI18n } from '../../i18n';
import type { EngineScore } from '../analysis/types';
import { formatEval, toWhiteWinPercent, type SideToMove } from './review';
import styles from './Review.module.css';

export interface EvalBarProps {
  score: EngineScore | null;
  sideToMove?: SideToMove;
  className?: string;
}

export function EvalBar({ score, sideToMove = 'w', className }: EvalBarProps) {
  const { t } = useI18n();
  const whitePercent = score ? toWhiteWinPercent(score, sideToMove) : 50;
  const label = formatEval(score, sideToMove);
  const style = { '--eval-pct': `${whitePercent}%` } as CSSProperties;

  return (
    <div
      className={cx(styles.evalWrap, className)}
      role="img"
      aria-label={
        score
          ? t('review.evalBar.label', {
              label,
              percent: Math.round(whitePercent),
            })
          : t('review.evalBar.unavailable')
      }
    >
      <div className={styles.evalBar} aria-hidden="true">
        <span className={styles.evalWhite} style={style} />
      </div>
      <span className={styles.evalLabel} aria-hidden="true">
        {label}
      </span>
    </div>
  );
}
