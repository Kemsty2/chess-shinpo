export const APP_VERSION: string = __APP_VERSION__;

export const APP_VERSION_STORAGE_KEY = 'chess-shinpo:last-seen-version';

export interface VersionChange {
  previousVersion: string;
  currentVersion: string;
}

type VersionStorage = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): VersionStorage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Pure read: reports a version change without writing to storage. */
export function readVersionChange(
  currentVersion: string = APP_VERSION,
  storage: VersionStorage | null = defaultStorage(),
): VersionChange | null {
  if (!storage || !currentVersion) return null;
  try {
    const previousVersion = storage.getItem(APP_VERSION_STORAGE_KEY);
    if (!previousVersion || previousVersion === currentVersion) return null;
    return { previousVersion, currentVersion };
  } catch {
    return null;
  }
}

/**
 * Records the version currently loaded and reports it when it replaces a
 * different previously seen version. First visits initialize silently so the
 * update notice only appears after an actual upgrade.
 */
export function recordVersionSeen(
  currentVersion: string = APP_VERSION,
  storage: VersionStorage | null = defaultStorage(),
): VersionChange | null {
  if (!storage || !currentVersion) return null;
  try {
    const previousVersion = storage.getItem(APP_VERSION_STORAGE_KEY);
    if (previousVersion === currentVersion) return null;
    storage.setItem(APP_VERSION_STORAGE_KEY, currentVersion);
    if (!previousVersion) return null;
    return { previousVersion, currentVersion };
  } catch {
    return null;
  }
}
