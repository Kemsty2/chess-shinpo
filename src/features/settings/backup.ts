import { t, type TranslationKey } from '../../i18n';
import {
  db as defaultDb,
  type AnalysisEntity,
  type ChessShinpoDB,
  type CoachLessonEntity,
  type GameEntity,
  type MoveEvalEntity,
  type ProfileEntity,
  type PuzzleDifficulty,
  type PuzzleEntity,
  type PuzzleOrigin,
  type PuzzleReviewEvent,
  type SettingsEntity,
  type SyncMonthEntity,
} from '../../db/database';
import {
  isValidChesscomUsername,
  isValidLichessUsername,
  normalizeUsername,
} from '../../db/repositories';
import {
  MOVE_CLASSIFICATIONS,
  normalizeClassificationThresholds,
  type ClassificationThresholds,
  type EngineScore,
  type MistakeTag,
  type MoveClassification,
} from '../analysis/types';
import type { LocalizedLessonMap, LocalizedPuzzleMap } from '../coach/content';
import { isPuzzleTheme, PUZZLE_THEMES, type PuzzleTheme } from '../puzzles/types';
import { validateAnalysisDepth, validateThresholds } from './model';
import { DATA_PROTECTION_DISMISSED_KEY } from './storage';

export const BACKUP_APP = 'chess-shinpo';
export const BACKUP_SCHEMA_VERSION = 1;
export const MAX_BACKUP_BYTES = 25 * 1024 * 1024;

export interface BackupData {
  profile: ProfileEntity[];
  games: GameEntity[];
  syncMonths: SyncMonthEntity[];
  analyses: AnalysisEntity[];
  moveEvals: MoveEvalEntity[];
  puzzles: PuzzleEntity[];
  reviewEvents: PuzzleReviewEvent[];
  coachLessons?: CoachLessonEntity[];
  settings: SettingsEntity[];
}

export interface BackupFile {
  app: typeof BACKUP_APP;
  schemaVersion: number;
  exportedAt: string;
  data: BackupData;
}

export interface BackupCounts {
  profile: number;
  games: number;
  syncMonths: number;
  analyses: number;
  moveEvals: number;
  puzzles: number;
  reviewEvents: number;
  coachLessons: number;
  settings: number;
}

export class BackupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackupError';
  }
}

type UnknownRecord = Record<string, unknown>;

const MISTAKE_TAGS: readonly MistakeTag[] = [
  'missed_mate',
  'allowed_mate',
  'missed_capture',
  'allowed_capture',
  'missed_fork',
];
const LEGACY_MOVE_CLASSIFICATIONS: readonly MoveClassification[] = [
  'best',
  'good',
  'inaccuracy',
  'mistake',
  'blunder',
];
const ANALYSIS_STATUSES = ['pending', 'running', 'done', 'failed', 'cancelled'] as const;
const GAME_ANALYSIS_STATUSES = ['pending', 'done', 'failed'] as const;
const USER_COLORS = ['white', 'black'] as const;
const GAME_RESULTS = ['1-0', '0-1', '1/2-1/2'] as const;
const GAME_OUTCOMES = ['win', 'loss', 'draw'] as const;
const TIME_CLASSES = ['bullet', 'blitz', 'rapid', 'daily', 'unknown'] as const;
const GAME_SOURCES = ['chesscom', 'lichess', 'pgn'] as const;
const ALLOWED_GAME_HOSTS = ['chess.com', 'lichess.org'];
const SIDES = ['w', 'b'] as const;
const REVIEW_RESULTS = ['solved', 'failed'] as const;
const PUZZLE_ORIGINS = ['game', 'generated'] as const;
const PUZZLE_DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
const BACKUP_LOCALES = ['en', 'fr'] as const;

function fail(message: string): never {
  throw new BackupError(message);
}

const LABEL_KEYS: Record<string, TranslationKey> = {
  'profile row': 'settings.backup.labels.profileRow',
  username: 'settings.backup.labels.username',
  'last synced time': 'settings.backup.labels.lastSyncedTime',
  'updated time': 'settings.backup.labels.updatedTime',
  'Lichess username': 'settings.backup.labels.lichessUsername',
  'Lichess last synced time': 'settings.backup.labels.lichessLastSyncedTime',
  'game row': 'settings.backup.labels.gameRow',
  url: 'settings.backup.labels.url',
  id: 'settings.backup.labels.id',
  color: 'settings.backup.labels.color',
  'white player': 'settings.backup.labels.whitePlayer',
  'black player': 'settings.backup.labels.blackPlayer',
  result: 'settings.backup.labels.result',
  outcome: 'settings.backup.labels.outcome',
  'time class': 'settings.backup.labels.timeClass',
  'time control': 'settings.backup.labels.timeControl',
  'rated flag': 'settings.backup.labels.ratedFlag',
  'end time': 'settings.backup.labels.endTime',
  opening: 'settings.backup.labels.opening',
  ECO: 'settings.backup.labels.eco',
  pgn: 'settings.backup.labels.pgn',
  'imported time': 'settings.backup.labels.importedTime',
  'analysis status': 'settings.backup.labels.analysisStatus',
  source: 'settings.backup.labels.source',
  'sync month row': 'settings.backup.labels.syncMonthRow',
  'fetched time': 'settings.backup.labels.fetchedTime',
  'game count': 'settings.backup.labels.gameCount',
  counts: 'settings.backup.labels.counts',
  thresholds: 'settings.backup.labels.thresholds',
  'analysis row': 'settings.backup.labels.analysisRow',
  'game id': 'settings.backup.labels.gameId',
  depth: 'settings.backup.labels.depth',
  status: 'settings.backup.labels.status',
  'total moves': 'settings.backup.labels.totalMoves',
  'analyzed moves': 'settings.backup.labels.analyzedMoves',
  accuracy: 'settings.backup.labels.accuracy',
  'average cp loss': 'settings.backup.labels.averageCpLoss',
  error: 'settings.backup.labels.error',
  'created at': 'settings.backup.labels.createdAt',
  'updated at': 'settings.backup.labels.updatedAt',
  'completed at': 'settings.backup.labels.completedAt',
  'move evaluation row': 'settings.backup.labels.moveEvaluationRow',
  tags: 'settings.backup.labels.tags',
  ply: 'settings.backup.labels.ply',
  'move number': 'settings.backup.labels.moveNumber',
  SAN: 'settings.backup.labels.san',
  UCI: 'settings.backup.labels.uci',
  'from square': 'settings.backup.labels.fromSquare',
  'to square': 'settings.backup.labels.toSquare',
  FEN: 'settings.backup.labels.fen',
  evalBefore: 'settings.backup.labels.evalBefore',
  evalAfter: 'settings.backup.labels.evalAfter',
  'best move': 'settings.backup.labels.bestMove',
  'best move SAN': 'settings.backup.labels.bestMoveSan',
  'played best flag': 'settings.backup.labels.playedBestFlag',
  'win percent before': 'settings.backup.labels.winPercentBefore',
  'win percent after': 'settings.backup.labels.winPercentAfter',
  'win percent drop': 'settings.backup.labels.winPercentDrop',
  'cp loss': 'settings.backup.labels.cpLoss',
  classification: 'settings.backup.labels.classification',
  'best line': 'settings.backup.labels.bestLine',
  'puzzle row': 'settings.backup.labels.puzzleRow',
  themes: 'settings.backup.labels.themes',
  theme: 'settings.backup.labels.theme',
  'side to move': 'settings.backup.labels.sideToMove',
  'played move': 'settings.backup.labels.playedMove',
  'played move SAN': 'settings.backup.labels.playedMoveSan',
  repetitions: 'settings.backup.labels.repetitions',
  'interval days': 'settings.backup.labels.intervalDays',
  'ease factor': 'settings.backup.labels.easeFactor',
  lapses: 'settings.backup.labels.lapses',
  'due date': 'settings.backup.labels.dueDate',
  'last reviewed time': 'settings.backup.labels.lastReviewedTime',
  'last result': 'settings.backup.labels.lastResult',
  'times solved': 'settings.backup.labels.timesSolved',
  'times failed': 'settings.backup.labels.timesFailed',
  'review event row': 'settings.backup.labels.reviewEventRow',
  'puzzle id': 'settings.backup.labels.puzzleId',
  'reviewed time': 'settings.backup.labels.reviewedTime',
  origin: 'settings.backup.labels.origin',
  title: 'settings.backup.labels.title',
  explanation: 'settings.backup.labels.explanation',
  difficulty: 'settings.backup.labels.difficulty',
  lessonId: 'settings.backup.labels.lessonId',
  'coach lesson row': 'settings.backup.labels.coachLessonRow',
  puzzleIds: 'settings.backup.labels.puzzleIds',
  moveCount: 'settings.backup.labels.moveCount',
  locale: 'settings.backup.labels.locale',
  analyzedGames: 'settings.backup.labels.analyzedGames',
  summary: 'settings.backup.labels.summary',
  concept: 'settings.backup.labels.concept',
  tips: 'settings.backup.labels.tips',
  translations: 'settings.backup.labels.translations',
  'settings row': 'settings.backup.labels.settingsRow',
};

function failInvalid(ctx: string, label: string): never {
  const key = LABEL_KEYS[label];
  fail(
    t('settings.backup.parseErrors.invalidField', {
      ctx,
      label: key ? t(key) : label,
    }),
  );
}

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function expectRecord(value: unknown, ctx: string, label: string): UnknownRecord {
  if (!isRecord(value)) failInvalid(ctx, label);
  return value;
}

function expectString(value: unknown, ctx: string, label: string): string {
  if (typeof value !== 'string') failInvalid(ctx, label);
  return value;
}

function expectNonEmptyString(value: unknown, ctx: string, label: string): string {
  if (typeof value !== 'string' || value.length === 0) failInvalid(ctx, label);
  return value;
}

function expectStringOrNull(value: unknown, ctx: string, label: string): string | null {
  if (value === null) return null;
  return expectString(value, ctx, label);
}

function expectNumber(value: unknown, ctx: string, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) failInvalid(ctx, label);
  return value;
}

function expectNumberOrNull(value: unknown, ctx: string, label: string): number | null {
  if (value === null) return null;
  return expectNumber(value, ctx, label);
}

function expectInteger(value: unknown, min: number, ctx: string, label: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min) {
    failInvalid(ctx, label);
  }
  return value;
}

function expectBoolean(value: unknown, ctx: string, label: string): boolean {
  if (typeof value !== 'boolean') failInvalid(ctx, label);
  return value;
}

function expectStringArray(value: unknown, ctx: string, label: string): string[] {
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) {
    failInvalid(ctx, label);
  }
  return [...value];
}

function expectEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  ctx: string,
  label: string,
): T {
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
    failInvalid(ctx, label);
  }
  return value as T;
}

function parseEngineScore(value: unknown, ctx: string, label: string): EngineScore {
  const record = expectRecord(value, ctx, label);
  if (record.type !== 'cp' && record.type !== 'mate') failInvalid(ctx, label);
  return { type: record.type, value: expectNumber(record.value, ctx, label) };
}

function parseThresholds(value: unknown, ctx: string): ClassificationThresholds {
  const record = expectRecord(value, ctx, 'thresholds');
  const hasNewFields = ['excellent', 'miss'].some((field) => record[field] !== undefined);
  if (!hasNewFields) {
    const normalized = normalizeClassificationThresholds({
      inaccuracy: record.inaccuracy as number,
      mistake: record.mistake as number,
      blunder: record.blunder as number,
    });
    if (
      record.inaccuracy !== normalized.inaccuracy ||
      record.mistake !== normalized.mistake ||
      record.blunder !== normalized.blunder ||
      validateThresholds(normalized)
    ) {
      fail(t('settings.backup.parseErrors.invalidThresholds', { ctx }));
    }
    return normalized;
  }
  const candidate = {
    excellent: record.excellent,
    inaccuracy: record.inaccuracy,
    mistake: record.mistake,
    miss: record.miss,
    blunder: record.blunder,
  };
  if (validateThresholds(candidate)) {
    fail(t('settings.backup.parseErrors.invalidThresholds', { ctx }));
  }
  return candidate as ClassificationThresholds;
}

function parseGamePlayer(value: unknown, ctx: string, label: string): GameEntity['white'] {
  if (!isRecord(value)) failInvalid(ctx, label);
  const username = expectString(value.username, ctx, label);
  const rating = expectNumberOrNull(value.rating, ctx, label);
  const result = expectString(value.result, ctx, label);
  return { username, rating, result };
}

function isAllowedUrl(value: string): boolean {
  if (value === '') return true;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' || parsed.username !== '' || parsed.password !== '') {
      return false;
    }
    const hostname = parsed.hostname.toLowerCase();
    return ALLOWED_GAME_HOSTS.some(
      (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
    );
  } catch {
    return false;
  }
}

function parseProfile(value: unknown, index: number): ProfileEntity {
  const ctx = `profile[${index}]`;
  const record = expectRecord(value, ctx, 'profile row');
  if (record.id !== 'local') {
    fail(t('settings.backup.parseErrors.mustHaveIdLocal', { ctx }));
  }
  const rawChesscom = expectString(record.chesscomUsername, ctx, 'username');
  const chesscomUsername = rawChesscom === '' ? '' : normalizeUsername(rawChesscom);
  if (chesscomUsername !== '' && !isValidChesscomUsername(chesscomUsername)) {
    fail(t('settings.backup.parseErrors.invalidChesscomUsername', { ctx }));
  }
  const profile: ProfileEntity = {
    id: 'local',
    chesscomUsername,
    lastSyncedAt: expectNumberOrNull(record.lastSyncedAt, ctx, 'last synced time'),
    updatedAt: expectNumber(record.updatedAt, ctx, 'updated time'),
  };
  if (record.lichessUsername !== undefined) {
    const rawLichess = expectString(record.lichessUsername, ctx, 'Lichess username');
    const lichessUsername = rawLichess === '' ? '' : normalizeUsername(rawLichess);
    if (lichessUsername !== '' && !isValidLichessUsername(lichessUsername)) {
      fail(t('settings.backup.parseErrors.invalidLichessUsername', { ctx }));
    }
    if (lichessUsername !== '') {
      profile.lichessUsername = lichessUsername;
    }
  }
  if (record.lichessLastSyncedAt !== undefined && profile.lichessUsername !== undefined) {
    profile.lichessLastSyncedAt = expectNumberOrNull(
      record.lichessLastSyncedAt,
      ctx,
      'Lichess last synced time',
    );
  }
  return profile;
}

function parseGame(value: unknown, index: number): GameEntity {
  const ctx = `games[${index}]`;
  const record = expectRecord(value, ctx, 'game row');
  const url = expectString(record.url, ctx, 'url');
  if (!isAllowedUrl(url)) failInvalid(ctx, 'url');
  const game: GameEntity = {
    id: expectNonEmptyString(record.id, ctx, 'id'),
    url,
    username: expectNonEmptyString(record.username, ctx, 'username'),
    userColor: expectEnum(record.userColor, USER_COLORS, ctx, 'color'),
    white: parseGamePlayer(record.white, ctx, 'white player'),
    black: parseGamePlayer(record.black, ctx, 'black player'),
    result: expectEnum(record.result, GAME_RESULTS, ctx, 'result'),
    userOutcome: expectEnum(record.userOutcome, GAME_OUTCOMES, ctx, 'outcome'),
    timeClass: expectEnum(record.timeClass, TIME_CLASSES, ctx, 'time class'),
    timeControl: expectString(record.timeControl, ctx, 'time control'),
    rated: expectBoolean(record.rated, ctx, 'rated flag'),
    endTime: expectNumber(record.endTime, ctx, 'end time'),
    opening: expectStringOrNull(record.opening, ctx, 'opening'),
    eco: expectStringOrNull(record.eco, ctx, 'ECO'),
    pgn: expectString(record.pgn, ctx, 'pgn'),
    importedAt: expectNumber(record.importedAt, ctx, 'imported time'),
    analysisStatus: expectEnum(
      record.analysisStatus,
      GAME_ANALYSIS_STATUSES,
      ctx,
      'analysis status',
    ),
  };
  if (record.source !== undefined) {
    game.source = expectEnum(record.source, GAME_SOURCES, ctx, 'source');
  }
  return game;
}

function parseSyncMonth(value: unknown, index: number): SyncMonthEntity {
  const ctx = `syncMonths[${index}]`;
  const record = expectRecord(value, ctx, 'sync month row');
  const url = expectNonEmptyString(record.url, ctx, 'url');
  if (!isAllowedUrl(url)) failInvalid(ctx, 'url');
  return {
    url,
    username: expectNonEmptyString(record.username, ctx, 'username'),
    fetchedAt: expectNumber(record.fetchedAt, ctx, 'fetched time'),
    gameCount: expectInteger(record.gameCount, 0, ctx, 'game count'),
  };
}

function parseCounts(value: unknown, ctx: string): Record<MoveClassification, number> {
  const record = expectRecord(value, ctx, 'counts');
  const counts = {} as Record<MoveClassification, number>;
  const hasNewFields = MOVE_CLASSIFICATIONS.some(
    (key) => !LEGACY_MOVE_CLASSIFICATIONS.includes(key) && record[key] !== undefined,
  );
  if (hasNewFields) {
    for (const key of MOVE_CLASSIFICATIONS) {
      counts[key] = expectInteger(record[key], 0, ctx, 'counts');
    }
    return counts;
  }
  for (const key of MOVE_CLASSIFICATIONS) {
    counts[key] = 0;
  }
  for (const key of LEGACY_MOVE_CLASSIFICATIONS) {
    counts[key] = expectInteger(record[key], 0, ctx, 'counts');
  }
  return counts;
}

function parseAnalysis(value: unknown, index: number): AnalysisEntity {
  const ctx = `analyses[${index}]`;
  const record = expectRecord(value, ctx, 'analysis row');
  return {
    gameId: expectNonEmptyString(record.gameId, ctx, 'game id'),
    depth: expectInteger(record.depth, 1, ctx, 'depth'),
    thresholds: parseThresholds(record.thresholds, ctx),
    status: expectEnum(record.status, ANALYSIS_STATUSES, ctx, 'status'),
    totalMoves: expectInteger(record.totalMoves, 0, ctx, 'total moves'),
    analyzedMoves: expectInteger(record.analyzedMoves, 0, ctx, 'analyzed moves'),
    accuracy: expectNumberOrNull(record.accuracy, ctx, 'accuracy'),
    averageCpLoss: expectNumberOrNull(record.averageCpLoss, ctx, 'average cp loss'),
    counts: parseCounts(record.counts, ctx),
    error: expectStringOrNull(record.error, ctx, 'error'),
    createdAt: expectNumber(record.createdAt, ctx, 'created at'),
    updatedAt: expectNumber(record.updatedAt, ctx, 'updated at'),
    completedAt: expectNumberOrNull(record.completedAt, ctx, 'completed at'),
  };
}

function parseMoveEval(value: unknown, index: number): MoveEvalEntity {
  const ctx = `moveEvals[${index}]`;
  const record = expectRecord(value, ctx, 'move evaluation row');
  const tags = expectStringArray(record.tags, ctx, 'tags');
  for (const tag of tags) {
    if (!(MISTAKE_TAGS as readonly string[]).includes(tag)) failInvalid(ctx, 'tags');
  }
  const row: MoveEvalEntity = {
    gameId: expectNonEmptyString(record.gameId, ctx, 'game id'),
    ply: expectInteger(record.ply, 1, ctx, 'ply'),
    moveNumber: expectInteger(record.moveNumber, 1, ctx, 'move number'),
    color: expectEnum(record.color, SIDES, ctx, 'color'),
    san: expectString(record.san, ctx, 'SAN'),
    uci: expectString(record.uci, ctx, 'UCI'),
    from: expectString(record.from, ctx, 'from square'),
    to: expectString(record.to, ctx, 'to square'),
    fenBefore: expectString(record.fenBefore, ctx, 'FEN'),
    fenAfter: expectString(record.fenAfter, ctx, 'FEN'),
    evalBefore: parseEngineScore(record.evalBefore, ctx, 'evalBefore'),
    evalAfter: parseEngineScore(record.evalAfter, ctx, 'evalAfter'),
    bestMove: expectStringOrNull(record.bestMove, ctx, 'best move'),
    bestMoveSan: expectStringOrNull(record.bestMoveSan, ctx, 'best move SAN'),
    playedBest: expectBoolean(record.playedBest, ctx, 'played best flag'),
    moverWinPercentBefore: expectNumber(record.moverWinPercentBefore, ctx, 'win percent before'),
    moverWinPercentAfter: expectNumber(record.moverWinPercentAfter, ctx, 'win percent after'),
    winPercentDrop: expectNumber(record.winPercentDrop, ctx, 'win percent drop'),
    cpLoss: expectNumber(record.cpLoss, ctx, 'cp loss'),
    classification: expectEnum(record.classification, MOVE_CLASSIFICATIONS, ctx, 'classification'),
    tags: tags as MistakeTag[],
    depth: expectInteger(record.depth, 1, ctx, 'depth'),
  };
  if (record.bestLine !== undefined) {
    row.bestLine = expectStringArray(record.bestLine, ctx, 'best line');
  }
  return row;
}

function parsePuzzle(value: unknown, index: number): PuzzleEntity {
  const ctx = `puzzles[${index}]`;
  const record = expectRecord(value, ctx, 'puzzle row');
  const tags = expectStringArray(record.tags, ctx, 'tags');
  for (const tag of tags) {
    if (!(MISTAKE_TAGS as readonly string[]).includes(tag)) failInvalid(ctx, 'tags');
  }
  const themes = expectStringArray(record.themes, ctx, 'themes');
  for (const theme of themes) {
    if (!isPuzzleTheme(theme)) failInvalid(ctx, 'themes');
  }
  const theme = expectEnum(record.theme, PUZZLE_THEMES, ctx, 'theme');
  const puzzle: PuzzleEntity = {
    id: expectNonEmptyString(record.id, ctx, 'id'),
    gameId: expectNonEmptyString(record.gameId, ctx, 'game id'),
    ply: expectInteger(record.ply, 1, ctx, 'ply'),
    moveNumber: expectInteger(record.moveNumber, 1, ctx, 'move number'),
    sideToMove: expectEnum(record.sideToMove, SIDES, ctx, 'side to move'),
    fen: expectString(record.fen, ctx, 'FEN'),
    bestMove: expectString(record.bestMove, ctx, 'best move'),
    bestMoveSan: expectString(record.bestMoveSan, ctx, 'best move SAN'),
    bestLine: expectStringArray(record.bestLine, ctx, 'best line'),
    playedMove: expectString(record.playedMove, ctx, 'played move'),
    playedMoveSan: expectString(record.playedMoveSan, ctx, 'played move SAN'),
    classification: expectEnum(record.classification, MOVE_CLASSIFICATIONS, ctx, 'classification'),
    tags: tags as MistakeTag[],
    themes: themes as PuzzleTheme[],
    theme,
    winPercentDrop: expectNumber(record.winPercentDrop, ctx, 'win percent drop'),
    cpLoss: expectNumber(record.cpLoss, ctx, 'cp loss'),
    repetitions: expectInteger(record.repetitions, 0, ctx, 'repetitions'),
    intervalDays: expectNumber(record.intervalDays, ctx, 'interval days'),
    easeFactor: expectNumber(record.easeFactor, ctx, 'ease factor'),
    lapses: expectInteger(record.lapses, 0, ctx, 'lapses'),
    dueAt: expectNumber(record.dueAt, ctx, 'due date'),
    lastReviewedAt: expectNumberOrNull(record.lastReviewedAt, ctx, 'last reviewed time'),
    lastResult:
      record.lastResult === null
        ? null
        : expectEnum(record.lastResult, REVIEW_RESULTS, ctx, 'last result'),
    timesSolved: expectInteger(record.timesSolved, 0, ctx, 'times solved'),
    timesFailed: expectInteger(record.timesFailed, 0, ctx, 'times failed'),
    createdAt: expectNumber(record.createdAt, ctx, 'created at'),
    updatedAt: expectNumber(record.updatedAt, ctx, 'updated at'),
  };
  if (record.origin !== undefined) {
    puzzle.origin = expectEnum(record.origin, PUZZLE_ORIGINS, ctx, 'origin') as PuzzleOrigin;
  }
  if (record.title !== undefined) puzzle.title = expectString(record.title, ctx, 'title');
  if (record.explanation !== undefined) {
    puzzle.explanation = expectString(record.explanation, ctx, 'explanation');
  }
  if (record.difficulty !== undefined) {
    puzzle.difficulty = expectEnum(
      record.difficulty,
      PUZZLE_DIFFICULTIES,
      ctx,
      'difficulty',
    ) as PuzzleDifficulty;
  }
  if (record.lessonId !== undefined) {
    puzzle.lessonId = expectString(record.lessonId, ctx, 'lessonId');
  }
  if (record.translations !== undefined) {
    const translations = parsePuzzleTranslations(record.translations, `${ctx}.translations`);
    if (Object.keys(translations).length > 0) puzzle.translations = translations;
  }
  return puzzle;
}

function parsePuzzleTranslations(value: unknown, ctx: string): LocalizedPuzzleMap {
  const record = expectRecord(value, ctx, 'translations');
  const translations: LocalizedPuzzleMap = {};
  for (const locale of BACKUP_LOCALES) {
    const raw = record[locale];
    if (raw === undefined) continue;
    const entryCtx = `${ctx}.${locale}`;
    const entry = expectRecord(raw, entryCtx, 'translations');
    translations[locale] = {
      title: expectNonEmptyString(entry.title, entryCtx, 'title'),
      explanation: expectNonEmptyString(entry.explanation, entryCtx, 'explanation'),
    };
  }
  return translations;
}

function parseLessonTranslations(value: unknown, ctx: string): LocalizedLessonMap {
  const record = expectRecord(value, ctx, 'translations');
  const translations: LocalizedLessonMap = {};
  for (const locale of BACKUP_LOCALES) {
    const raw = record[locale];
    if (raw === undefined) continue;
    const entryCtx = `${ctx}.${locale}`;
    const entry = expectRecord(raw, entryCtx, 'translations');
    translations[locale] = {
      title: expectNonEmptyString(entry.title, entryCtx, 'title'),
      summary: expectString(entry.summary, entryCtx, 'summary'),
      concept: expectString(entry.concept, entryCtx, 'concept'),
      tips: expectStringArray(entry.tips, entryCtx, 'tips'),
    };
  }
  return translations;
}

function parseCoachLesson(value: unknown, index: number): CoachLessonEntity {
  const ctx = `coachLessons[${index}]`;
  const record = expectRecord(value, ctx, 'coach lesson row');
  const theme = expectEnum(record.theme, PUZZLE_THEMES, ctx, 'theme');
  const tips = expectStringArray(record.tips, ctx, 'tips');
  const puzzleIds = expectStringArray(record.puzzleIds, ctx, 'puzzleIds');
  const moveCount = expectInteger(record.moveCount, 1, ctx, 'moveCount');
  if (moveCount > 5) failInvalid(ctx, 'moveCount');
  const lesson: CoachLessonEntity = {
    id: expectNonEmptyString(record.id, ctx, 'id'),
    title: expectNonEmptyString(record.title, ctx, 'title'),
    summary: expectString(record.summary, ctx, 'summary'),
    concept: expectString(record.concept, ctx, 'concept'),
    tips,
    theme,
    puzzleIds,
    moveCount,
    locale: expectString(record.locale, ctx, 'locale'),
    analyzedGames: expectInteger(record.analyzedGames, 0, ctx, 'analyzedGames'),
    createdAt: expectNumber(record.createdAt, ctx, 'created at'),
  };
  if (record.gameId !== undefined) {
    lesson.gameId = expectNonEmptyString(record.gameId, ctx, 'game id');
  }
  if (record.translations !== undefined) {
    const translations = parseLessonTranslations(record.translations, `${ctx}.translations`);
    if (Object.keys(translations).length > 0) lesson.translations = translations;
  }
  return lesson;
}

function parseReviewEvent(value: unknown, index: number): PuzzleReviewEvent {
  const ctx = `reviewEvents[${index}]`;
  const record = expectRecord(value, ctx, 'review event row');
  const event: PuzzleReviewEvent = {
    puzzleId: expectNonEmptyString(record.puzzleId, ctx, 'puzzle id'),
    gameId: expectNonEmptyString(record.gameId, ctx, 'game id'),
    theme: expectEnum(record.theme, PUZZLE_THEMES, ctx, 'theme'),
    result: expectEnum(record.result, REVIEW_RESULTS, ctx, 'result'),
    reviewedAt: expectNumber(record.reviewedAt, ctx, 'reviewed time'),
  };
  if (record.id !== undefined && record.id !== null) {
    event.id = expectInteger(record.id, 1, ctx, 'id');
  }
  return event;
}

function parseSettingsRow(value: unknown, index: number): SettingsEntity {
  const ctx = `settings[${index}]`;
  const record = expectRecord(value, ctx, 'settings row');
  if (record.id !== 'local') {
    fail(t('settings.backup.parseErrors.mustHaveIdLocal', { ctx }));
  }
  const depthError = validateAnalysisDepth(record.analysisDepth);
  if (depthError) {
    fail(t('settings.backup.parseErrors.invalidAnalysisDepth', { ctx }));
  }
  return {
    id: 'local',
    analysisDepth: record.analysisDepth as number,
    thresholds: parseThresholds(record.thresholds, ctx),
    updatedAt: expectNumber(record.updatedAt, ctx, 'updated time'),
  };
}

function parseBackupValue(value: unknown): BackupFile {
  if (!isRecord(value) || value.app !== BACKUP_APP) {
    fail(t('settings.backup.parseErrors.notBackup'));
  }
  if (typeof value.schemaVersion !== 'number' || !Number.isInteger(value.schemaVersion)) {
    fail(t('settings.backup.parseErrors.unsupportedVersion'));
  }
  if (value.schemaVersion > BACKUP_SCHEMA_VERSION) {
    fail(t('settings.backup.parseErrors.newerVersion'));
  }
  if (value.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    fail(t('settings.backup.parseErrors.unsupportedVersion'));
  }
  if (typeof value.exportedAt !== 'string' || Number.isNaN(Date.parse(value.exportedAt))) {
    fail(t('settings.backup.parseErrors.invalidExportDate'));
  }
  if (!isRecord(value.data)) {
    fail(t('settings.backup.parseErrors.missingData'));
  }
  const data = value.data;

  const list = (key: keyof BackupData): unknown[] => {
    const rows = data[key];
    if (!Array.isArray(rows)) {
      fail(t('settings.backup.parseErrors.sectionMustBeList', { section: key }));
    }
    return rows;
  };

  const profileRows = list('profile');
  if (profileRows.length > 1) {
    fail(t('settings.backup.parseErrors.profileTooManyRows'));
  }
  const settingsRows = list('settings');
  if (settingsRows.length > 1) {
    fail(t('settings.backup.parseErrors.settingsTooManyRows'));
  }
  const coachLessonRows = data.coachLessons === undefined ? [] : list('coachLessons');

  return {
    app: BACKUP_APP,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: value.exportedAt,
    data: {
      profile: profileRows.map(parseProfile),
      games: list('games').map(parseGame),
      syncMonths: list('syncMonths').map(parseSyncMonth),
      analyses: list('analyses').map(parseAnalysis),
      moveEvals: list('moveEvals').map(parseMoveEval),
      puzzles: list('puzzles').map(parsePuzzle),
      reviewEvents: list('reviewEvents').map(parseReviewEvent),
      coachLessons: coachLessonRows.map(parseCoachLesson),
      settings: settingsRows.map(parseSettingsRow),
    },
  };
}

export function summarizeBackup(backup: BackupFile): BackupCounts {
  return {
    profile: backup.data.profile.length,
    games: backup.data.games.length,
    syncMonths: backup.data.syncMonths.length,
    analyses: backup.data.analyses.length,
    moveEvals: backup.data.moveEvals.length,
    puzzles: backup.data.puzzles.length,
    reviewEvents: backup.data.reviewEvents.length,
    coachLessons: backup.data.coachLessons?.length ?? 0,
    settings: backup.data.settings.length,
  };
}

export async function createBackup(
  db: ChessShinpoDB = defaultDb,
  now: Date = new Date(),
): Promise<BackupFile> {
  const [
    profile,
    games,
    syncMonths,
    analyses,
    moveEvals,
    puzzles,
    reviewEvents,
    coachLessons,
    settings,
  ] = await Promise.all([
    db.profile.toArray(),
    db.games.toArray(),
    db.syncMonths.toArray(),
    db.analyses.toArray(),
    db.moveEvals.toArray(),
    db.puzzles.toArray(),
    db.reviewEvents.toArray(),
    db.coachLessons.toArray(),
    db.settings.toArray(),
  ]);
  return {
    app: BACKUP_APP,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    data: {
      profile,
      games,
      syncMonths,
      analyses,
      moveEvals,
      puzzles,
      reviewEvents,
      coachLessons,
      settings,
    },
  };
}

export function serializeBackup(backup: BackupFile): string {
  return JSON.stringify(backup, null, 2);
}

export function parseBackup(raw: string): BackupFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    fail(t('settings.backup.parseErrors.invalidJson'));
  }
  return parseBackupValue(parsed);
}

export function backupFileName(date: Date = new Date()): string {
  return `chess-shinpo-backup-${date.toISOString().slice(0, 10)}.json`;
}

export async function applyBackup(
  backup: BackupFile,
  db: ChessShinpoDB = defaultDb,
): Promise<BackupCounts> {
  const validated = parseBackupValue(backup);
  const { data } = validated;

  await db.transaction(
    'rw',
    [
      db.profile,
      db.games,
      db.syncMonths,
      db.analyses,
      db.moveEvals,
      db.evalCache,
      db.puzzles,
      db.reviewEvents,
      db.coachLessons,
      db.settings,
    ],
    async () => {
      await Promise.all([
        db.profile.clear(),
        db.games.clear(),
        db.syncMonths.clear(),
        db.analyses.clear(),
        db.moveEvals.clear(),
        db.evalCache.clear(),
        db.puzzles.clear(),
        db.reviewEvents.clear(),
        db.coachLessons.clear(),
        db.settings.clear(),
      ]);
      if (data.profile.length > 0) await db.profile.bulkPut(data.profile);
      if (data.games.length > 0) await db.games.bulkPut(data.games);
      if (data.syncMonths.length > 0) await db.syncMonths.bulkPut(data.syncMonths);
      if (data.analyses.length > 0) await db.analyses.bulkPut(data.analyses);
      if (data.moveEvals.length > 0) await db.moveEvals.bulkPut(data.moveEvals);
      if (data.puzzles.length > 0) await db.puzzles.bulkPut(data.puzzles);
      if (data.reviewEvents.length > 0) await db.reviewEvents.bulkPut(data.reviewEvents);
      if (data.coachLessons && data.coachLessons.length > 0) {
        await db.coachLessons.bulkPut(data.coachLessons);
      }
      if (data.settings.length > 0) await db.settings.bulkPut(data.settings);
    },
  );

  return summarizeBackup(validated);
}

export async function clearAllData(db: ChessShinpoDB = defaultDb): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.profile,
      db.games,
      db.syncMonths,
      db.analyses,
      db.moveEvals,
      db.evalCache,
      db.puzzles,
      db.reviewEvents,
      db.coachLessons,
      db.settings,
    ],
    async () => {
      await Promise.all([
        db.profile.clear(),
        db.games.clear(),
        db.syncMonths.clear(),
        db.analyses.clear(),
        db.moveEvals.clear(),
        db.evalCache.clear(),
        db.puzzles.clear(),
        db.reviewEvents.clear(),
        db.coachLessons.clear(),
        db.settings.clear(),
      ]);
    },
  );
  // A full reset should bring back the Home data-protection reminder.
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(DATA_PROTECTION_DISMISSED_KEY);
    }
  } catch {
    // Ignore unavailable storage; the reset itself succeeded.
  }
}

function readFileText(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new BackupError(t('settings.backup.parseErrors.readFileFailed')));
    reader.readAsText(file);
  });
}

export async function importBackupFile(file: File): Promise<BackupFile> {
  if (file.size > MAX_BACKUP_BYTES) {
    fail(t('settings.backup.parseErrors.fileTooLarge'));
  }
  const text = await readFileText(file);
  return parseBackup(text);
}
