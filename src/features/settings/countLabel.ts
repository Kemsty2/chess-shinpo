import type { TranslationKey, TranslationParams } from '../../i18n';

export type Translate = (key: TranslationKey, params?: TranslationParams) => string;

export type CountKind = 'game' | 'puzzle' | 'analysis';

const COUNT_KEYS: Record<CountKind, TranslationKey> = {
  game: 'settings.counts.game',
  puzzle: 'settings.counts.puzzle',
  analysis: 'settings.counts.analysis',
};

export function countLabel(t: Translate, count: number, kind: CountKind): string {
  return t(COUNT_KEYS[kind], { count });
}
