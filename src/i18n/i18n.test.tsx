import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getLocale,
  LOCALE_STORAGE_KEY,
  LOCALES,
  resetI18n,
  setLocale,
  subscribeLocale,
  t,
  translate,
  useI18n,
  type TranslationKey,
} from './index';

function LocaleProbe() {
  const { locale, setLocale: changeLocale, t: translateKey, locales } = useI18n();
  return (
    <div>
      <span data-testid="locale">{locale}</span>
      <span data-testid="title">{translateKey('common.notFound.title')}</span>
      <span data-testid="count">{translateKey('common.units.gameCount', { count: 2 })}</span>
      <span data-testid="option-count">{locales.length}</span>
      <button type="button" onClick={() => changeLocale('fr')}>
        French
      </button>
      <button type="button" onClick={() => changeLocale('en')}>
        English
      </button>
    </div>
  );
}

afterEach(() => {
  resetI18n();
  vi.restoreAllMocks();
});

describe('i18n', () => {
  it('defaults to English and translates with interpolation and plurals', () => {
    expect(getLocale()).toBe('en');
    expect(document.documentElement.lang).toBe('en');
    expect(t('common.notFound.title')).toBe('Page not found');
    expect(t('common.units.gameCount', { count: 1 })).toBe('1 game');
    expect(t('common.units.gameCount', { count: 2 })).toBe('2 games');
    expect(t('common.units.gameCount', { count: 0 })).toBe('0 games');
    expect(t('common.pagination.summary', { current: 2, total: 5 })).toBe('Page 2 of 5');
    expect(t('common.pagination.summary', { current: 2 })).toBe('Page 2 of {total}');
    expect(translate('common.notFound.title', undefined, 'fr')).toBe('Page introuvable');
  });

  it('switches to French, persists, updates document lang and rerenders subscribers', async () => {
    const user = userEvent.setup();
    render(<LocaleProbe />);

    expect(screen.getByTestId('locale')).toHaveTextContent('en');
    expect(screen.getByTestId('title')).toHaveTextContent('Page not found');
    expect(screen.getByTestId('option-count')).toHaveTextContent('2');
    expect(LOCALES.map((locale) => locale.code)).toEqual(['en', 'fr']);

    await user.click(screen.getByRole('button', { name: 'French' }));

    expect(getLocale()).toBe('fr');
    expect(document.documentElement.lang).toBe('fr');
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('fr');
    expect(screen.getByTestId('locale')).toHaveTextContent('fr');
    expect(screen.getByTestId('title')).toHaveTextContent('Page introuvable');
    expect(screen.getByTestId('count')).toHaveTextContent('2 parties');
    expect(t('common.units.gameCount', { count: 0 })).toBe('0 partie');
    expect(t('common.units.gameCount', { count: 1 })).toBe('1 partie');

    await user.click(screen.getByRole('button', { name: 'English' }));
    expect(screen.getByTestId('locale')).toHaveTextContent('en');
    expect(screen.getByTestId('title')).toHaveTextContent('Page not found');
  });

  it('keeps working in memory when storage is unavailable and ignores invalid locales', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    setLocale('fr');
    expect(getLocale()).toBe('fr');
    expect(t('common.notFound.title')).toBe('Page introuvable');
    setItem.mockRestore();

    setLocale('de' as never);
    expect(getLocale()).toBe('fr');
  });

  it('returns the key for unknown messages and falls back to simple plural rules', () => {
    expect(t('common.missing.key' as TranslationKey)).toBe('common.missing.key');

    const original = Intl.PluralRules;
    class ThrowingPluralRules {
      constructor() {
        throw new Error('unsupported');
      }
    }
    Object.defineProperty(Intl, 'PluralRules', {
      configurable: true,
      writable: true,
      value: ThrowingPluralRules,
    });
    try {
      expect(t('common.units.gameCount', { count: 1 })).toBe('1 game');
      expect(t('common.units.gameCount', { count: 3 })).toBe('3 games');
      expect(t('common.units.gameCount')).toBe('{count} games');
    } finally {
      Object.defineProperty(Intl, 'PluralRules', {
        configurable: true,
        writable: true,
        value: original,
      });
    }
  });

  it('notifies subscribers and stops after unsubscribe', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeLocale(listener);
    act(() => setLocale('fr'));
    expect(listener).toHaveBeenCalledTimes(1);
    act(() => setLocale('fr'));
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    act(() => setLocale('en'));
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
