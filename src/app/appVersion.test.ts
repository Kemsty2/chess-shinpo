import { describe, expect, it, vi } from 'vitest';
import {
  APP_VERSION,
  APP_VERSION_STORAGE_KEY,
  readVersionChange,
  recordVersionSeen,
} from './appVersion';

type VersionStorage = Pick<Storage, 'getItem' | 'setItem'>;

function memoryStorage(initial: Record<string, string> = {}): VersionStorage & {
  values: Map<string, string>;
} {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

describe('readVersionChange', () => {
  it('reports a differing stored version without writing', () => {
    const storage = memoryStorage({ [APP_VERSION_STORAGE_KEY]: '0.1.0' });

    expect(readVersionChange('0.2.0', storage)).toEqual({
      previousVersion: '0.1.0',
      currentVersion: '0.2.0',
    });
    expect(storage.getItem(APP_VERSION_STORAGE_KEY)).toBe('0.1.0');
  });

  it('returns nothing for a first visit, same version, missing storage or errors', () => {
    const failingGet: VersionStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: vi.fn(),
    };

    expect(readVersionChange('0.2.0', memoryStorage())).toBeNull();
    expect(
      readVersionChange('0.2.0', memoryStorage({ [APP_VERSION_STORAGE_KEY]: '0.2.0' })),
    ).toBeNull();
    expect(readVersionChange('0.2.0', null)).toBeNull();
    expect(readVersionChange('', memoryStorage())).toBeNull();
    expect(readVersionChange('0.2.0', failingGet)).toBeNull();
  });
});

describe('recordVersionSeen', () => {
  it('initializes silently on a first visit', () => {
    const storage = memoryStorage();

    expect(recordVersionSeen('0.2.0', storage)).toBeNull();
    expect(storage.getItem(APP_VERSION_STORAGE_KEY)).toBe('0.2.0');
  });

  it('returns nothing when the version is unchanged', () => {
    const storage = memoryStorage({ [APP_VERSION_STORAGE_KEY]: '0.2.0' });

    expect(recordVersionSeen('0.2.0', storage)).toBeNull();
    expect(storage.getItem(APP_VERSION_STORAGE_KEY)).toBe('0.2.0');
  });

  it('reports and records a version change', () => {
    const storage = memoryStorage({ [APP_VERSION_STORAGE_KEY]: '0.1.0' });

    expect(recordVersionSeen('0.2.0', storage)).toEqual({
      previousVersion: '0.1.0',
      currentVersion: '0.2.0',
    });
    expect(storage.getItem(APP_VERSION_STORAGE_KEY)).toBe('0.2.0');
  });

  it('uses localStorage by default', () => {
    window.localStorage.setItem(APP_VERSION_STORAGE_KEY, '0.0.1');

    expect(recordVersionSeen('0.2.0')).toEqual({
      previousVersion: '0.0.1',
      currentVersion: '0.2.0',
    });
    expect(window.localStorage.getItem(APP_VERSION_STORAGE_KEY)).toBe('0.2.0');
  });

  it('ignores missing storage, empty versions and storage errors', () => {
    const failingGet: VersionStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: vi.fn(),
    };
    const failingSet: VersionStorage = {
      getItem: () => '0.1.0',
      setItem: () => {
        throw new Error('quota');
      },
    };

    expect(recordVersionSeen('0.2.0', null)).toBeNull();
    expect(recordVersionSeen('', memoryStorage())).toBeNull();
    expect(recordVersionSeen('0.2.0', failingGet)).toBeNull();
    expect(recordVersionSeen('0.2.0', failingSet)).toBeNull();
  });

  it('exposes the version injected at build time', () => {
    expect(APP_VERSION).toBe(__APP_VERSION__);
    expect(APP_VERSION).toMatch(/^[0-9a-f]{7,40}$/i);
  });
});
