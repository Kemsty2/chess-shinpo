import { useCallback, useMemo, useSyncExternalStore } from 'react';
import {
  getLocale,
  LOCALES,
  setLocale,
  subscribeLocale,
  translate,
  type TranslationKey,
} from './runtime';
import type { Locale, TranslationParams } from './types';

export * from './runtime';
export type { CatalogShape, Locale, Message, PluralMessage, TranslationParams } from './types';

export interface I18nValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: TranslationKey, params?: TranslationParams) => string;
  locales: typeof LOCALES;
}

export function useI18n(): I18nValue {
  const locale = useSyncExternalStore(subscribeLocale, getLocale, getLocale);
  const t = useCallback(
    (key: TranslationKey, params?: TranslationParams) => translate(key, params, locale),
    [locale],
  );
  return useMemo(() => ({ locale, setLocale, t, locales: LOCALES }), [locale, t]);
}
