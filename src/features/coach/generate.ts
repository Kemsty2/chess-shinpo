import {
  db as defaultDb,
  type ChessShinpoDB,
  type CoachLessonEntity,
  type PuzzleDifficulty,
  type PuzzleEntity,
} from '../../db/database';
import type { MistakeTag } from '../analysis/types';
import { normalizeFen } from '../analysis/fen';
import { INITIAL_EASE_FACTOR } from '../puzzles/srs';
import { type PuzzleTheme } from '../puzzles/types';
import type {
  CoachGenerationRequest,
  CoachGenerationResponse,
  GeneratedLessonDraft,
  GeneratedPuzzleDraft,
  PuzzleMoveCount,
  SkippedPuzzle,
  WeaknessProfile,
} from './types';
import { AI_CONTENT_LOCALES, type LocalizedLessonMap, type LocalizedPuzzleMap } from './content';
import { CoachError } from './types';
import { validateGeneratedPuzzle } from './validate';
import { toGenerationProfile } from './weaknessProfile';

export const COACH_ENDPOINT = '/api/llm/generate-puzzles';
export const GENERATED_GAME_ID = 'generated';
export const MAX_GENERATION_COUNT = 10;
export const MIN_PUZZLE_MOVE_COUNT = 1;
export const MAX_PUZZLE_MOVE_COUNT = 5;
export const COACH_PUZZLE_PREFIX = 'generated:';
export const COACH_LESSON_PREFIX = 'coach:';

const THEME_SET = new Set<PuzzleTheme>([
  'missed_mate',
  'allowed_mate',
  'missed_capture',
  'allowed_capture',
  'missed_fork',
  'positional',
]);
const DIFFICULTIES = new Set<PuzzleDifficulty>(['easy', 'medium', 'hard']);
const MISTAKE_TAG_SET = new Set<MistakeTag>([
  'missed_mate',
  'allowed_mate',
  'missed_capture',
  'allowed_capture',
  'missed_fork',
]);

export interface GenerateCoachOptions {
  count: number;
  themes: PuzzleTheme[];
  locale: 'en' | 'fr';
  profile: WeaknessProfile;
  /** Optional fixed solver move counts for tests; omitted picks random 1-5 lengths. */
  moveCounts?: number[];
  /** Optional source game when generating from one game analysis; stored locally only. */
  gameId?: string;
}

export interface CoachBatchResult {
  lesson: CoachLessonEntity;
  puzzles: PuzzleEntity[];
  skipped: SkippedPuzzle[];
}

export interface GenerateCoachDeps {
  fetchImpl?: typeof fetch;
  now?: number;
}

/** Simple deterministic FNV-1a hash used for local generated IDs. */
export function hashString(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function clampMoveCount(value: number): PuzzleMoveCount {
  if (!Number.isFinite(value)) return 1;
  return Math.min(
    MAX_PUZZLE_MOVE_COUNT,
    Math.max(MIN_PUZZLE_MOVE_COUNT, Math.floor(value)),
  ) as PuzzleMoveCount;
}

/** Picks one random solver move count from 1 to 5 for each requested puzzle. */
export function pickRandomMoveCounts(
  count: number,
  random: () => number = Math.random,
): PuzzleMoveCount[] {
  const safeCount = Math.min(MAX_GENERATION_COUNT, Math.max(1, Math.floor(count)));
  return Array.from({ length: safeCount }, () =>
    clampMoveCount(Math.floor(random() * MAX_PUZZLE_MOVE_COUNT) + 1),
  );
}

export function resolveMoveCounts(
  options: Pick<GenerateCoachOptions, 'count' | 'moveCounts'>,
  random: () => number = Math.random,
): PuzzleMoveCount[] {
  const count = Math.min(MAX_GENERATION_COUNT, Math.max(1, Math.floor(options.count)));
  const picked = pickRandomMoveCounts(count, random);
  if (!options.moveCounts) return picked;
  return picked.map((fallback, index) => clampMoveCount(options.moveCounts?.[index] ?? fallback));
}

export function buildGenerationRequest(options: GenerateCoachOptions): CoachGenerationRequest {
  const themes = options.themes.filter((theme) => THEME_SET.has(theme));
  const count = Math.min(MAX_GENERATION_COUNT, Math.max(1, Math.floor(options.count)));
  return {
    locale: options.locale,
    locales: [...AI_CONTENT_LOCALES],
    count,
    moveCounts: resolveMoveCounts(options),
    themes: themes.length > 0 ? [...new Set(themes)] : ['positional'],
    profile: toGenerationProfile(options.profile),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed === '' || trimmed.length > maxLength) return null;
  return trimmed;
}

function parsePuzzleTranslations(value: unknown): LocalizedPuzzleMap | undefined {
  if (!isRecord(value)) return undefined;
  const translations: LocalizedPuzzleMap = {};
  for (const locale of AI_CONTENT_LOCALES) {
    const entry = value[locale];
    if (!isRecord(entry)) continue;
    const title = readString(entry.title, 120);
    const explanation = readString(entry.explanation, 600);
    if (!title || !explanation) continue;
    translations[locale] = { title, explanation };
  }
  return Object.keys(translations).length > 0 ? translations : undefined;
}

function parseLessonTranslations(value: unknown): LocalizedLessonMap | undefined {
  if (!isRecord(value)) return undefined;
  const translations: LocalizedLessonMap = {};
  for (const locale of AI_CONTENT_LOCALES) {
    const entry = value[locale];
    if (!isRecord(entry)) continue;
    const title = readString(entry.title, 120);
    const summary = readString(entry.summary, 600);
    const concept = readString(entry.concept, 1200);
    const tipsRaw = Array.isArray(entry.tips) ? entry.tips : [];
    const tips = tipsRaw
      .map((tip) => readString(tip, 400))
      .filter((tip): tip is string => tip !== null)
      .slice(0, 4);
    if (!title || !summary || !concept || tips.length === 0) continue;
    translations[locale] = { title, summary, concept, tips };
  }
  return Object.keys(translations).length > 0 ? translations : undefined;
}

function firstPuzzleTranslation(
  translations: LocalizedPuzzleMap | undefined,
): { title: string; explanation: string } | undefined {
  if (!translations) return undefined;
  for (const locale of AI_CONTENT_LOCALES) {
    const entry = translations[locale];
    if (entry) return entry;
  }
  return undefined;
}

function firstLessonTranslation(
  translations: LocalizedLessonMap | undefined,
): { title: string; summary: string; concept: string; tips: string[] } | undefined {
  if (!translations) return undefined;
  for (const locale of AI_CONTENT_LOCALES) {
    const entry = translations[locale];
    if (entry) return entry;
  }
  return undefined;
}

function parsePuzzleDraft(value: unknown): GeneratedPuzzleDraft | null {
  if (!isRecord(value)) return null;
  const theme =
    typeof value.theme === 'string' && THEME_SET.has(value.theme as PuzzleTheme)
      ? (value.theme as PuzzleTheme)
      : null;
  const fen = readString(value.fen, 160);
  const translations = parsePuzzleTranslations(value.translations);
  const fallbackTranslation = firstPuzzleTranslation(translations);
  const title = readString(value.title, 120) ?? fallbackTranslation?.title ?? null;
  const explanation =
    readString(value.explanation, 600) ?? fallbackTranslation?.explanation ?? null;
  const moveCount = value.moveCount;
  const solution = value.solution;
  const difficulty =
    typeof value.difficulty === 'string' && DIFFICULTIES.has(value.difficulty as PuzzleDifficulty)
      ? (value.difficulty as PuzzleDifficulty)
      : 'medium';
  if (
    !theme ||
    !fen ||
    !title ||
    !explanation ||
    typeof moveCount !== 'number' ||
    !Number.isInteger(moveCount) ||
    moveCount < 1 ||
    moveCount > 5 ||
    !Array.isArray(solution) ||
    solution.length < 1 ||
    solution.length > 9 ||
    !solution.every((move): move is string => typeof move === 'string' && move.trim() !== '')
  ) {
    return null;
  }
  return {
    theme,
    fen,
    moveCount,
    solution: solution.map((move) => move.trim()),
    title,
    explanation,
    ...(translations ? { translations } : {}),
    difficulty,
  };
}

function parseLessonDraft(value: unknown, fallbackTheme: PuzzleTheme): GeneratedLessonDraft | null {
  if (!isRecord(value)) return null;
  const translations = parseLessonTranslations(value.translations);
  const fallbackTranslation = firstLessonTranslation(translations);
  const title = readString(value.title, 120) ?? fallbackTranslation?.title ?? null;
  const summary = readString(value.summary, 600) ?? fallbackTranslation?.summary ?? null;
  const concept = readString(value.concept, 1200) ?? fallbackTranslation?.concept ?? null;
  const tipsRaw = Array.isArray(value.tips) ? value.tips : [];
  const parsedTips = tipsRaw
    .map((tip) => readString(tip, 400))
    .filter((tip): tip is string => tip !== null)
    .slice(0, 4);
  const tips = parsedTips.length > 0 ? parsedTips : (fallbackTranslation?.tips ?? []);
  const theme =
    typeof value.theme === 'string' && THEME_SET.has(value.theme as PuzzleTheme)
      ? (value.theme as PuzzleTheme)
      : fallbackTheme;
  if (!title || !summary || !concept || tips.length === 0) return null;
  return {
    title,
    summary,
    concept,
    tips,
    theme,
    ...(translations ? { translations } : {}),
  };
}

/** Strictly parses the generation endpoint response on the client. */
export function parseGenerationResponse(value: unknown): CoachGenerationResponse {
  if (!isRecord(value)) throw new CoachError('llm_invalid_response');
  const puzzlesRaw = Array.isArray(value.puzzles) ? value.puzzles : [];
  const puzzles = puzzlesRaw
    .map(parsePuzzleDraft)
    .filter((puzzle): puzzle is GeneratedPuzzleDraft => puzzle !== null);
  if (puzzles.length === 0) throw new CoachError('llm_invalid_response');
  const firstTheme = puzzles[0]?.theme ?? 'positional';
  const lesson = parseLessonDraft(value.lesson, firstTheme);
  if (!lesson) throw new CoachError('llm_invalid_response');
  return { lesson, puzzles };
}

async function readErrorCode(response: Response): Promise<string | null> {
  try {
    const body: unknown = await response.json();
    if (isRecord(body) && typeof body.error === 'string') return body.error;
  } catch {
    // Ignore non-JSON error bodies.
  }
  return null;
}

function errorForStatus(status: number, code: string | null): CoachError {
  if (status === 503 && code === 'llm_not_configured') return new CoachError('llm_not_configured');
  if (status === 429 || code === 'llm_rate_limited') return new CoachError('llm_rate_limited');
  if (status === 504 || code === 'llm_timeout') return new CoachError('llm_timeout');
  if (status === 400 || code === 'invalid_request') return new CoachError('invalid_request');
  if (code === 'llm_invalid_response') return new CoachError('llm_invalid_response');
  if (status >= 500 || code === 'llm_upstream_error') return new CoachError('llm_upstream_error');
  return new CoachError('request_failed');
}

export async function requestCoachGeneration(
  options: GenerateCoachOptions,
  fetchImpl: typeof fetch = fetch,
): Promise<CoachGenerationResponse> {
  const request = buildGenerationRequest(options);
  let response: Response;
  try {
    response = await fetchImpl(COACH_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(request),
    });
  } catch {
    throw new CoachError('network_error');
  }
  if (!response.ok) {
    throw errorForStatus(response.status, await readErrorCode(response));
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new CoachError('llm_invalid_response');
  }
  return parseGenerationResponse(body);
}

export function buildGeneratedPuzzles(
  response: CoachGenerationResponse,
  options: Pick<GenerateCoachOptions, 'themes'>,
  existingFens: ReadonlySet<string>,
  lessonId: string,
  now: number,
): { puzzles: PuzzleEntity[]; skipped: SkippedPuzzle[] } {
  const seen = new Set(existingFens);
  const puzzles: PuzzleEntity[] = [];
  const skipped: SkippedPuzzle[] = [];

  response.puzzles.forEach((draft, index) => {
    const validation = validateGeneratedPuzzle(draft, {
      moveCount: draft.moveCount,
      themes: options.themes,
    });
    if (!validation.ok) {
      skipped.push({ index, reason: validation.reason });
      return;
    }
    const value = validation.value;
    if (seen.has(value.normalizedFen)) {
      skipped.push({ index, reason: 'duplicate_position' });
      return;
    }
    seen.add(value.normalizedFen);
    const id = `${COACH_PUZZLE_PREFIX}${hashString(`${value.normalizedFen}|${value.uciLine.join('|')}`)}`;
    const tags: MistakeTag[] = MISTAKE_TAG_SET.has(value.theme as MistakeTag)
      ? [value.theme as MistakeTag]
      : [];
    const title = draft.title.trim();
    const explanation = draft.explanation.trim();
    puzzles.push({
      id,
      origin: 'generated',
      gameId: GENERATED_GAME_ID,
      ply: 1,
      moveNumber: value.moveNumber,
      sideToMove: value.sideToMove,
      fen: value.fen,
      bestMove: value.bestMove,
      bestMoveSan: value.bestMoveSan,
      bestLine: value.uciLine,
      ...(title !== '' ? { title } : {}),
      ...(explanation !== '' ? { explanation } : {}),
      ...(draft.translations ? { translations: draft.translations } : {}),
      difficulty: draft.difficulty,
      lessonId,
      playedMove: '',
      playedMoveSan: '',
      classification: 'best',
      tags,
      themes: [value.theme],
      theme: value.theme,
      winPercentDrop: 0,
      cpLoss: 0,
      repetitions: 0,
      intervalDays: 0,
      easeFactor: INITIAL_EASE_FACTOR,
      lapses: 0,
      dueAt: now,
      lastReviewedAt: null,
      lastResult: null,
      timesSolved: 0,
      timesFailed: 0,
      createdAt: now,
      updatedAt: now,
    });
  });

  return { puzzles, skipped };
}

export function buildCoachLesson(
  lesson: GeneratedLessonDraft,
  puzzleIds: string[],
  options: { moveCount: number; analyzedGames: number; locale: string; gameId?: string },
  now: number,
): CoachLessonEntity {
  const id = `${COACH_LESSON_PREFIX}${hashString(`${lesson.title}|${lesson.theme}|${now}|${puzzleIds.length}`)}`;
  return {
    id,
    title: lesson.title,
    summary: lesson.summary,
    concept: lesson.concept,
    tips: [...lesson.tips],
    theme: lesson.theme,
    puzzleIds: [...puzzleIds],
    moveCount: options.moveCount,
    locale: options.locale,
    ...(lesson.translations ? { translations: lesson.translations } : {}),
    analyzedGames: options.analyzedGames,
    ...(options.gameId ? { gameId: options.gameId } : {}),
    createdAt: now,
  };
}

export function existingPuzzleFens(puzzles: PuzzleEntity[]): Set<string> {
  const keys = new Set<string>();
  for (const puzzle of puzzles) {
    const normalized = normalizeFen(puzzle.fen);
    if (normalized) keys.add(normalized);
  }
  return keys;
}

export async function generateCoachBatch(
  options: GenerateCoachOptions,
  db: ChessShinpoDB = defaultDb,
  deps: GenerateCoachDeps = {},
): Promise<CoachBatchResult> {
  if (
    !Number.isInteger(options.count) ||
    options.count < 1 ||
    options.count > MAX_GENERATION_COUNT
  ) {
    throw new CoachError('invalid_request');
  }
  const moveCounts = resolveMoveCounts(options);
  const requestOptions: GenerateCoachOptions = { ...options, moveCounts };
  const response = await requestCoachGeneration(requestOptions, deps.fetchImpl);
  const now = deps.now ?? Date.now();
  const existing = await db.puzzles.toArray();
  const lessonId = `${COACH_LESSON_PREFIX}${hashString(`${response.lesson.title}|${now}`)}`;
  const { puzzles, skipped } = buildGeneratedPuzzles(
    response,
    options,
    existingPuzzleFens(existing),
    lessonId,
    now,
  );
  if (puzzles.length === 0) {
    throw new CoachError('no_valid_puzzles');
  }
  const maxMoveCount = puzzles.reduce(
    (max, puzzle) => Math.max(max, Math.max(1, Math.ceil(puzzle.bestLine.length / 2))),
    1,
  );
  const lesson = buildCoachLesson(
    response.lesson,
    puzzles.map((puzzle) => puzzle.id),
    {
      moveCount: maxMoveCount,
      analyzedGames: options.profile.analyzedGames,
      locale: options.locale,
      ...(options.gameId ? { gameId: options.gameId } : {}),
    },
    now,
  );
  const storedLesson: CoachLessonEntity = { ...lesson, id: lessonId };
  await db.transaction('rw', db.puzzles, db.coachLessons, async () => {
    await db.puzzles.bulkPut(puzzles);
    await db.coachLessons.put(storedLesson);
  });
  return { lesson: storedLesson, puzzles, skipped };
}
