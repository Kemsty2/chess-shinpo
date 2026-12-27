import { t, type TranslationKey } from '../../i18n';
import type { PuzzleTheme } from './types';

export interface ThemeLesson {
  overline: string;
  concept: string;
  tips: string[];
}

interface LessonKeys {
  overline: TranslationKey;
  concept: TranslationKey;
  tips: readonly [TranslationKey, TranslationKey];
}

const LESSON_KEYS: Record<PuzzleTheme, LessonKeys> = {
  missed_mate: {
    overline: 'puzzles.lessons.missed_mate.overline',
    concept: 'puzzles.lessons.missed_mate.concept',
    tips: ['puzzles.lessons.missed_mate.tips.first', 'puzzles.lessons.missed_mate.tips.second'],
  },
  allowed_mate: {
    overline: 'puzzles.lessons.allowed_mate.overline',
    concept: 'puzzles.lessons.allowed_mate.concept',
    tips: ['puzzles.lessons.allowed_mate.tips.first', 'puzzles.lessons.allowed_mate.tips.second'],
  },
  missed_capture: {
    overline: 'puzzles.lessons.missed_capture.overline',
    concept: 'puzzles.lessons.missed_capture.concept',
    tips: [
      'puzzles.lessons.missed_capture.tips.first',
      'puzzles.lessons.missed_capture.tips.second',
    ],
  },
  allowed_capture: {
    overline: 'puzzles.lessons.allowed_capture.overline',
    concept: 'puzzles.lessons.allowed_capture.concept',
    tips: [
      'puzzles.lessons.allowed_capture.tips.first',
      'puzzles.lessons.allowed_capture.tips.second',
    ],
  },
  missed_fork: {
    overline: 'puzzles.lessons.missed_fork.overline',
    concept: 'puzzles.lessons.missed_fork.concept',
    tips: ['puzzles.lessons.missed_fork.tips.first', 'puzzles.lessons.missed_fork.tips.second'],
  },
  positional: {
    overline: 'puzzles.lessons.positional.overline',
    concept: 'puzzles.lessons.positional.concept',
    tips: ['puzzles.lessons.positional.tips.first', 'puzzles.lessons.positional.tips.second'],
  },
};

function lessonFor(theme: PuzzleTheme): ThemeLesson {
  const keys = LESSON_KEYS[theme];
  return {
    overline: t(keys.overline),
    concept: t(keys.concept),
    tips: [t(keys.tips[0]), t(keys.tips[1])],
  };
}

/**
 * Lesson copy is resolved through getters so it always follows the active
 * locale instead of freezing at module import time.
 */
export const THEME_LESSONS: Record<PuzzleTheme, ThemeLesson> = {
  get missed_mate() {
    return lessonFor('missed_mate');
  },
  get allowed_mate() {
    return lessonFor('allowed_mate');
  },
  get missed_capture() {
    return lessonFor('missed_capture');
  },
  get allowed_capture() {
    return lessonFor('allowed_capture');
  },
  get missed_fork() {
    return lessonFor('missed_fork');
  },
  get positional() {
    return lessonFor('positional');
  },
};
