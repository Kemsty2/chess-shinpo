import type { Locale } from '../../i18n';
import type { PuzzleDifficulty } from '../../db/database';
import type { PuzzleTheme } from '../puzzles/types';
import type { GamePhase } from '../progress/stats';
import type { LocalizedLessonMap, LocalizedPuzzleMap } from './content';

export interface ThemeWeakness {
  theme: PuzzleTheme;
  mistakes: number;
  weightedLoss: number;
  averageLoss: number;
}

export interface PhaseWeakness {
  phase: GamePhase;
  moves: number;
  blunders: number;
  blunderRate: number | null;
}

export interface OpeningWeakness {
  name: string;
  games: number;
  accuracy: number | null;
}

/** Aggregated weakness summary built locally from completed game analyses. */
export interface WeaknessProfile {
  analyzedGames: number;
  totalGames: number;
  averageAccuracy: number | null;
  blunderRate: number | null;
  themes: ThemeWeakness[];
  phases: PhaseWeakness[];
  openings: OpeningWeakness[];
  /** Themes ordered by weighted loss, ready to target in generation. */
  weakThemes: PuzzleTheme[];
}

export type PuzzleMoveCount = 1 | 2 | 3 | 4 | 5;

export interface CoachGenerationRequest {
  locale: Locale;
  /** UI locales to request localized content for (en + fr). */
  locales: Locale[];
  count: number;
  /** Required solver move count (1-5) for each puzzle, in order. */
  moveCounts: PuzzleMoveCount[];
  themes: PuzzleTheme[];
  profile: Omit<WeaknessProfile, 'weakThemes'>;
}

/** Server-normalized generated puzzle candidate before chess validation. */
export interface GeneratedPuzzleDraft {
  theme: PuzzleTheme;
  fen: string;
  moveCount: number;
  solution: string[];
  title: string;
  explanation: string;
  translations?: LocalizedPuzzleMap;
  difficulty: PuzzleDifficulty;
}

export interface GeneratedLessonDraft {
  title: string;
  summary: string;
  concept: string;
  tips: string[];
  theme: PuzzleTheme;
  translations?: LocalizedLessonMap;
}

export interface CoachGenerationResponse {
  lesson: GeneratedLessonDraft;
  puzzles: GeneratedPuzzleDraft[];
}

export type CoachErrorCode =
  | 'llm_not_configured'
  | 'llm_rate_limited'
  | 'llm_timeout'
  | 'llm_upstream_error'
  | 'llm_invalid_response'
  | 'invalid_request'
  | 'request_failed'
  | 'network_error'
  | 'no_valid_puzzles';

export class CoachError extends Error {
  readonly code: CoachErrorCode;

  constructor(code: CoachErrorCode) {
    super(code);
    this.name = 'CoachError';
    this.code = code;
  }
}

export interface SkippedPuzzle {
  index: number;
  reason: string;
}
