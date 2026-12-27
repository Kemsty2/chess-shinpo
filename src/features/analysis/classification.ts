import { t } from '../../i18n';
import {
  capturedValue,
  createsFork,
  deliversCheckmate,
  isPromotionMove,
  isSacrifice,
  materialGain,
} from './tactics';
import {
  DEFAULT_CLASSIFICATION_THRESHOLDS,
  type ClassificationThresholds,
  type EngineScore,
  type MoveClassification,
} from './types';

export const MOVE_CLASSIFICATION_LABELS: Record<MoveClassification, string> = {
  get brilliant() {
    return t('common.classifications.brilliant');
  },
  get great() {
    return t('common.classifications.great');
  },
  get tricky() {
    return t('common.classifications.tricky');
  },
  get best() {
    return t('common.classifications.best');
  },
  get excellent() {
    return t('common.classifications.excellent');
  },
  get good() {
    return t('common.classifications.good');
  },
  get book() {
    return t('common.classifications.book');
  },
  get inaccuracy() {
    return t('common.classifications.inaccuracy');
  },
  get mistake() {
    return t('common.classifications.mistake');
  },
  get miss() {
    return t('common.classifications.miss');
  },
  get blunder() {
    return t('common.classifications.blunder');
  },
};

export const MOVE_CLASSIFICATION_SYMBOLS: Record<MoveClassification, string> = {
  brilliant: '!!',
  great: '!',
  tricky: '!?',
  best: '★',
  excellent: '+',
  good: '✓',
  book: 'B',
  inaccuracy: '?',
  mistake: '?!',
  miss: '×',
  blunder: '??',
};

export const MOVE_CLASSIFICATION_MARKS: Record<MoveClassification, string> = {
  ...MOVE_CLASSIFICATION_SYMBOLS,
  good: '',
};

export function classificationMark(classification: MoveClassification): string {
  return MOVE_CLASSIFICATION_MARKS[classification];
}

export function classificationFromDrop(
  winPercentDrop: number,
  playedBest: boolean,
  thresholds: ClassificationThresholds = DEFAULT_CLASSIFICATION_THRESHOLDS,
): MoveClassification {
  if (playedBest) return 'best';
  if (winPercentDrop >= thresholds.blunder) return 'blunder';
  if (winPercentDrop >= thresholds.mistake) return 'mistake';
  if (winPercentDrop >= thresholds.inaccuracy) return 'inaccuracy';
  if (winPercentDrop <= thresholds.excellent) return 'excellent';
  return 'good';
}

export interface MoveClassificationInput {
  fenBefore?: string;
  fenAfter?: string;
  playedUci: string;
  bestMove: string | null;
  replyBestMove?: string | null;
  evalBefore: EngineScore;
  evalAfter: EngineScore;
  moverWinPercentBefore: number;
  moverWinPercentAfter: number;
  winPercentDrop: number;
  playedBest: boolean;
  isBook?: boolean;
  thresholds?: ClassificationThresholds;
}

function isMissedWin(
  input: MoveClassificationInput,
  thresholds: ClassificationThresholds,
): boolean {
  if (input.winPercentDrop < thresholds.miss) return false;
  // Allowing a forced mate is a blunder, not a missed win.
  if (input.evalAfter.type === 'mate' && input.evalAfter.value > 0) return false;

  const missedMate =
    input.evalBefore.type === 'mate' &&
    input.evalBefore.value > 0 &&
    input.evalAfter.type !== 'mate';
  if (missedMate) return true;

  if (input.moverWinPercentBefore < 65) return false;
  if (input.moverWinPercentAfter < 50) return true;

  const fen = input.fenBefore;
  const best = input.bestMove;
  if (!fen || !best || best === input.playedUci) return false;
  const missedTactic =
    (capturedValue(fen, best) > 0 && capturedValue(fen, input.playedUci) === 0) ||
    (createsFork(fen, best) && !createsFork(fen, input.playedUci));
  return missedTactic && input.moverWinPercentAfter < 70;
}

function isBrilliantMove(input: MoveClassificationInput): boolean {
  const fen = input.fenBefore;
  if (!fen || !input.playedBest) return false;
  if (input.moverWinPercentAfter < 50) return false;
  if (input.moverWinPercentBefore >= 98) return false;
  return isSacrifice(fen, input.playedUci);
}

function isGreatMove(input: MoveClassificationInput): boolean {
  const fen = input.fenBefore;
  if (!fen || !input.playedBest) return false;
  if (deliversCheckmate(fen, input.playedUci)) return false;
  if (createsFork(fen, input.playedUci)) return true;
  if (isPromotionMove(input.playedUci)) return true;
  return materialGain(fen, input.playedUci) >= 2;
}

function isTrickyMove(input: MoveClassificationInput): boolean {
  const fen = input.fenBefore;
  if (!fen || input.playedBest) return false;
  if (createsFork(fen, input.playedUci)) return true;
  return isSacrifice(fen, input.playedUci) && input.moverWinPercentAfter >= 45;
}

/**
 * Classifies a played move using engine evaluations plus lightweight tactical
 * heuristics and opening-book membership.
 */
export function classifyMove(input: MoveClassificationInput): MoveClassification {
  const thresholds = input.thresholds ?? DEFAULT_CLASSIFICATION_THRESHOLDS;
  const base = classificationFromDrop(input.winPercentDrop, input.playedBest, thresholds);
  const severe = base === 'inaccuracy' || base === 'mistake' || base === 'blunder';

  if (severe) {
    if (isMissedWin(input, thresholds)) return 'miss';
    return base;
  }
  if (input.isBook) return 'book';
  if (input.playedBest) {
    if (isBrilliantMove(input)) return 'brilliant';
    if (isGreatMove(input)) return 'great';
    return 'best';
  }
  if (isTrickyMove(input)) return 'tricky';
  return base === 'excellent' ? 'excellent' : 'good';
}
