import type { Locale } from '../../i18n/types';

/** Locales AI-generated titles and explanations are stored in. */
export const AI_CONTENT_LOCALES: readonly Locale[] = ['en', 'fr'];

export interface LocalizedLessonContent {
  title: string;
  summary: string;
  concept: string;
  tips: string[];
}

export interface LocalizedPuzzleContent {
  title: string;
  explanation: string;
}

export type LocalizedLessonMap = Partial<Record<Locale, LocalizedLessonContent>>;
export type LocalizedPuzzleMap = Partial<Record<Locale, LocalizedPuzzleContent>>;

export interface LessonContentView extends LocalizedLessonContent {
  translations?: LocalizedLessonMap;
}

export interface PuzzleContentView {
  title?: string;
  explanation?: string;
  translations?: LocalizedPuzzleMap;
}

/** Returns the stored lesson text for the given locale, falling back to its primary fields. */
export function localizedLessonContent(
  lesson: LessonContentView,
  locale: Locale,
): LocalizedLessonContent {
  const translated = lesson.translations?.[locale];
  if (translated) return translated;
  return {
    title: lesson.title,
    summary: lesson.summary,
    concept: lesson.concept,
    tips: lesson.tips,
  };
}

/** Returns the stored puzzle text for the given locale, falling back to its primary fields. */
export function localizedPuzzleContent(
  puzzle: PuzzleContentView,
  locale: Locale,
): { title?: string; explanation?: string } {
  const translated = puzzle.translations?.[locale];
  if (translated) return translated;
  return { title: puzzle.title, explanation: puzzle.explanation };
}
