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
  missed_mate: 'Missed mate',
  allowed_mate: 'Allowed mate',
  missed_capture: 'Missed capture',
  allowed_capture: 'Allowed capture',
  missed_fork: 'Missed fork',
  positional: 'Positional play',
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
