export const DATA_PROTECTION_DISMISSED_KEY = 'chess-shinpo:data-protection-dismissed';

export interface StorageEstimateLike {
  usage?: number;
  quota?: number;
}

export interface StorageManagerLike {
  persisted?: () => Promise<boolean>;
  persist?: () => Promise<boolean>;
  estimate?: () => Promise<StorageEstimateLike>;
}

export interface StorageStatus {
  supported: boolean;
  persisted: boolean;
  usage: number | null;
  quota: number | null;
}

function getStorage(): StorageManagerLike | undefined {
  if (typeof navigator === 'undefined') return undefined;
  const storage = (navigator as Navigator & { storage?: StorageManagerLike }).storage;
  return storage && typeof storage === 'object' ? storage : undefined;
}

export async function getStorageStatus(): Promise<StorageStatus> {
  const storage = getStorage();
  if (!storage) {
    return { supported: false, persisted: false, usage: null, quota: null };
  }

  let persisted = false;
  let usage: number | null = null;
  let quota: number | null = null;

  try {
    if (typeof storage.persisted === 'function') {
      persisted = Boolean(await storage.persisted());
    }
  } catch {
    persisted = false;
  }

  try {
    if (typeof storage.estimate === 'function') {
      const estimate = await storage.estimate();
      if (typeof estimate.usage === 'number' && Number.isFinite(estimate.usage)) {
        usage = estimate.usage;
      }
      if (typeof estimate.quota === 'number' && Number.isFinite(estimate.quota)) {
        quota = estimate.quota;
      }
    }
  } catch {
    usage = null;
    quota = null;
  }

  return { supported: true, persisted, usage, quota };
}

export async function requestPersistentStorage(): Promise<boolean> {
  const storage = getStorage();
  if (!storage || typeof storage.persist !== 'function') return false;
  try {
    return Boolean(await storage.persist());
  } catch {
    return false;
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unitIndex = -1;
  do {
    value /= 1024;
    unitIndex += 1;
  } while (value >= 1024 && unitIndex < units.length - 1);
  const unit = units[unitIndex] ?? 'TB';
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${unit}`;
}
