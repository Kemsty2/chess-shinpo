export type EngineScore = { type: 'cp'; value: number } | { type: 'mate'; value: number };

export interface EngineEvaluation {
  /** Evaluation from the side-to-move perspective. */
  score: EngineScore;
  /** Best move in UCI notation (e.g. e2e4, e7e8q), or null when none is available. */
  bestMove: string | null;
  /** Principal variation in UCI notation. */
  pv: string[];
  /** Depth actually reached by the engine. */
  depth: number;
}

export interface EngineEvalRequest {
  fen: string;
  depth: number;
  signal?: AbortSignal;
}

export interface EngineClient {
  evaluate(request: EngineEvalRequest): Promise<EngineEvaluation>;
  dispose(): void;
}

export const MOVE_CLASSIFICATIONS = [
  'brilliant',
  'great',
  'tricky',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
] as const;

export type MoveClassification = (typeof MOVE_CLASSIFICATIONS)[number];

export const SEVERE_CLASSIFICATIONS = ['inaccuracy', 'mistake', 'miss', 'blunder'] as const;

export type SevereClassification = (typeof SEVERE_CLASSIFICATIONS)[number];

const SEVERE_SET = new Set<MoveClassification>(SEVERE_CLASSIFICATIONS);

export function isSevereClassification(
  classification: MoveClassification,
): classification is SevereClassification {
  return SEVERE_SET.has(classification);
}

export type MistakeTag =
  'missed_mate' | 'allowed_mate' | 'missed_capture' | 'allowed_capture' | 'missed_fork';

export interface ClassificationThresholds {
  /** Win-percentage drop up to which a non-best move is still excellent. */
  excellent: number;
  /** Win-percentage drop that makes a move an inaccuracy. */
  inaccuracy: number;
  /** Win-percentage drop that makes a move a mistake. */
  mistake: number;
  /** Win-percentage drop that labels a missed win as a miss. */
  miss: number;
  /** Win-percentage drop that makes a move a blunder. */
  blunder: number;
}

export const CLASSIFICATION_THRESHOLD_FIELDS = [
  'excellent',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
] as const satisfies readonly (keyof ClassificationThresholds)[];

export const DEFAULT_CLASSIFICATION_THRESHOLDS: ClassificationThresholds = {
  excellent: 2,
  inaccuracy: 10,
  mistake: 20,
  miss: 25,
  blunder: 30,
};

function isThresholdValue(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 1 && value <= 100;
}

function clampThreshold(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Fills missing threshold fields with sensible defaults. Used for legacy
 * settings/analyses that predate the expanded classification set.
 */
export function normalizeClassificationThresholds(
  value: Partial<ClassificationThresholds> | undefined,
): ClassificationThresholds {
  const inaccuracy = isThresholdValue(value?.inaccuracy)
    ? value.inaccuracy
    : DEFAULT_CLASSIFICATION_THRESHOLDS.inaccuracy;
  const mistake = isThresholdValue(value?.mistake)
    ? value.mistake
    : DEFAULT_CLASSIFICATION_THRESHOLDS.mistake;
  const blunder = isThresholdValue(value?.blunder)
    ? value.blunder
    : DEFAULT_CLASSIFICATION_THRESHOLDS.blunder;
  const excellent = isThresholdValue(value?.excellent)
    ? value.excellent
    : Math.max(1, Math.min(DEFAULT_CLASSIFICATION_THRESHOLDS.excellent, inaccuracy));
  const miss = isThresholdValue(value?.miss)
    ? value.miss
    : clampThreshold(Math.round((mistake + blunder) / 2), mistake, Math.max(mistake, blunder));
  return { excellent, inaccuracy, mistake, miss, blunder };
}

export function thresholdsEqual(
  left: ClassificationThresholds | undefined,
  right: ClassificationThresholds | undefined,
): boolean {
  if (!left || !right) return false;
  return CLASSIFICATION_THRESHOLD_FIELDS.every((field) => left[field] === right[field]);
}

export const ANALYSIS_DEPTH_QUICK = 12;
export const ANALYSIS_DEPTH_DEEP = 18;
export const DEFAULT_ANALYSIS_DEPTH = ANALYSIS_DEPTH_QUICK;
