import { t } from '../../i18n';
import type { MistakeTag } from '../analysis/types';

export type PuzzleTheme =
  | 'missed_mate'
  | 'allowed_mate'
  | 'missed_capture'
  | 'allowed_capture'
  | 'missed_fork'
  | 'positional';

export const PUZZLE_THEMES: readonly PuzzleTheme[] = [
  'missed_mate',
  'allowed_mate',
  'missed_capture',
  'allowed_capture',
  'missed_fork',
  'positional',
];

export const THEME_LABELS: Record<PuzzleTheme, string> = {
  get missed_mate() {
    return t('common.themes.missed_mate');
  },
  get allowed_mate() {
    return t('common.themes.allowed_mate');
  },
  get missed_capture() {
    return t('common.themes.missed_capture');
  },
  get allowed_capture() {
    return t('common.themes.allowed_capture');
  },
  get missed_fork() {
    return t('common.themes.missed_fork');
  },
  get positional() {
    return t('common.themes.positional');
  },
};

export function isPuzzleTheme(value: string | null | undefined): value is PuzzleTheme {
  return (
    value !== null && value !== undefined && (PUZZLE_THEMES as readonly string[]).includes(value)
  );
}

/** Returns every matching mistake theme in canonical order, falling back to positional play. */
export function themesForTags(tags: MistakeTag[]): PuzzleTheme[] {
  const matched = PUZZLE_THEMES.filter((theme) => tags.includes(theme as MistakeTag));
  return matched.length > 0 ? matched : ['positional'];
}

export function themeForTags(tags: MistakeTag[]): PuzzleTheme {
  return themesForTags(tags)[0] ?? 'positional';
}
