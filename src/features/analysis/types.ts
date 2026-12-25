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

export type MoveClassification = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

export type MistakeTag =
  'missed_mate' | 'allowed_mate' | 'missed_capture' | 'allowed_capture' | 'missed_fork';

export interface ClassificationThresholds {
  /** Win-percentage drop that makes a move an inaccuracy. */
  inaccuracy: number;
  /** Win-percentage drop that makes a move a mistake. */
  mistake: number;
  /** Win-percentage drop that makes a move a blunder. */
  blunder: number;
}

export const DEFAULT_CLASSIFICATION_THRESHOLDS: ClassificationThresholds = {
  inaccuracy: 10,
  mistake: 20,
  blunder: 30,
};

export const ANALYSIS_DEPTH_QUICK = 12;
export const ANALYSIS_DEPTH_DEEP = 18;
export const DEFAULT_ANALYSIS_DEPTH = ANALYSIS_DEPTH_QUICK;
