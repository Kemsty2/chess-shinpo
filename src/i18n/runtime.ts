import en from './locales/en';
import fr from './locales/fr';
import type { Catalog, Locale, Message, PluralMessage, TranslationParams } from './types';

export const LOCALE_STORAGE_KEY = 'chess-shinpo:locale';

export const LOCALES = [
  { code: 'en', label: 'English' },
  { code: 'fr', label: 'Français' },
] as const satisfies readonly { code: Locale; label: string }[];

type Leaf = string | { readonly one: string; readonly other: string };

type MessageKeyOf<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends Leaf
    ? Prefix extends ''
      ? K
      : `${Prefix}.${K}`
    : MessageKeyOf<T[K], Prefix extends '' ? K : `${Prefix}.${K}`>;
}[keyof T & string];

export type TranslationKey = MessageKeyOf<typeof en>;

function isLocale(value: unknown): value is Locale {
  return value === 'en' || value === 'fr';
}

function isPluralMessage(value: Message | Catalog | undefined): value is PluralMessage {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as PluralMessage).one === 'string' &&
    typeof (value as PluralMessage).other === 'string'
  );
}

function flattenCatalog(catalog: Catalog, prefix = '', out = new Map<string, Message>()) {
  for (const [key, value] of Object.entries(catalog)) {
    const fullKey = prefix === '' ? key : `${prefix}.${key}`;
    if (typeof value === 'string' || isPluralMessage(value)) {
      out.set(fullKey, value);
    } else {
      flattenCatalog(value, fullKey, out);
    }
  }
  return out;
}

const CATALOGS: Record<Locale, Map<string, Message>> = {
  en: flattenCatalog(en as unknown as Catalog),
  fr: flattenCatalog(fr as unknown as Catalog),
};

function readStoredLocale(): Locale {
  if (typeof window === 'undefined') return 'en';
  try {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    return isLocale(stored) ? stored : 'en';
  } catch {
    return 'en';
  }
}

let currentLocale: Locale = readStoredLocale();
const listeners = new Set<() => void>();

function syncDocumentLang(locale: Locale): void {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale;
  }
}

syncDocumentLang(currentLocale);

export function getLocale(): Locale {
  return currentLocale;
}

export function setLocale(locale: Locale): void {
  if (!isLocale(locale)) return;
  const changed = locale !== currentLocale;
  currentLocale = locale;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    }
  } catch {
    // Storage may be unavailable (private mode); the in-memory locale still works.
  }
  syncDocumentLang(locale);
  if (changed) {
    for (const listener of listeners) listener();
  }
}

/** Test helper: switches the locale without touching storage. */
export function resetI18n(locale: Locale = 'en'): void {
  currentLocale = locale;
  syncDocumentLang(locale);
  for (const listener of listeners) listener();
}

export function subscribeLocale(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function selectPlural(
  message: PluralMessage,
  params: TranslationParams | undefined,
  locale: Locale,
): string {
  const count = params?.count;
  if (typeof count !== 'number' || Number.isNaN(count)) return message.other;
  let category: Intl.LDMLPluralRule = count === 1 ? 'one' : 'other';
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.PluralRules === 'function') {
      category = new Intl.PluralRules(locale).select(count);
    }
  } catch {
    // Fall back to the simple one/other rule above.
  }
  return category === 'one' ? message.one : message.other;
}

function interpolate(template: string, params?: TranslationParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = params[name];
    return value === undefined ? match : String(value);
  });
}

export function translate(
  key: TranslationKey,
  params?: TranslationParams,
  locale: Locale = currentLocale,
): string {
  const message = CATALOGS[locale].get(key) ?? CATALOGS.en.get(key);
  if (message === undefined) return key;
  const template = typeof message === 'string' ? message : selectPlural(message, params, locale);
  return interpolate(template, params);
}

export function t(key: TranslationKey, params?: TranslationParams): string {
  return translate(key, params, currentLocale);
}
