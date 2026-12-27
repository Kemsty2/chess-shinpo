export type Locale = 'en' | 'fr';

export interface PluralMessage {
  one: string;
  other: string;
}

export type Message = string | PluralMessage;

export interface Catalog {
  readonly [key: string]: Message | Catalog;
}

/**
 * Recursively widens a source catalog's literal strings to plain strings while
 * preserving its exact shape. Other locales use it so missing or extra keys
 * fail type checking.
 */
export type CatalogShape<T> = {
  [K in keyof T]: T[K] extends string
    ? string
    : T[K] extends { readonly one: string; readonly other: string }
      ? { one: string; other: string }
      : CatalogShape<T[K]>;
};

export type TranslationParams = Record<string, string | number | undefined>;
