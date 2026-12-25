import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  formatBytes,
  getStorageStatus,
  requestPersistentStorage,
  type StorageManagerLike,
} from './storage';

const originalStorage = Object.getOwnPropertyDescriptor(navigator, 'storage');

function setStorage(value: StorageManagerLike | undefined) {
  Object.defineProperty(navigator, 'storage', {
    configurable: true,
    value,
  });
}

afterEach(() => {
  if (originalStorage) {
    Object.defineProperty(navigator, 'storage', originalStorage);
  } else {
    delete (navigator as unknown as Record<string, unknown>).storage;
  }
});

describe('storage helpers', () => {
  it('reports unsupported when the Storage API is missing', async () => {
    setStorage(undefined);
    expect(await getStorageStatus()).toEqual({
      supported: false,
      persisted: false,
      usage: null,
      quota: null,
    });
    expect(await requestPersistentStorage()).toBe(false);
  });

  it('reads persisted state and usage estimates', async () => {
    setStorage({
      persisted: vi.fn().mockResolvedValue(true),
      persist: vi.fn(),
      estimate: vi.fn().mockResolvedValue({ usage: 2048, quota: 1024 * 1024 }),
    });
    expect(await getStorageStatus()).toEqual({
      supported: true,
      persisted: true,
      usage: 2048,
      quota: 1024 * 1024,
    });
  });

  it('tolerates rejected persisted and estimate calls', async () => {
    setStorage({
      persisted: vi.fn().mockRejectedValue(new Error('denied')),
      persist: vi.fn(),
      estimate: vi.fn().mockRejectedValue(new Error('unavailable')),
    });
    expect(await getStorageStatus()).toEqual({
      supported: true,
      persisted: false,
      usage: null,
      quota: null,
    });

    setStorage({
      persisted: vi.fn().mockResolvedValue(false),
      persist: vi.fn(),
      estimate: vi.fn().mockResolvedValue({}),
    });
    expect(await getStorageStatus()).toEqual({
      supported: true,
      persisted: false,
      usage: null,
      quota: null,
    });
  });

  it('requests persistent storage and handles rejection', async () => {
    const persist = vi.fn().mockResolvedValue(true);
    setStorage({ persisted: vi.fn(), persist, estimate: vi.fn() });
    expect(await requestPersistentStorage()).toBe(true);
    expect(persist).toHaveBeenCalledTimes(1);

    const denied = vi.fn().mockResolvedValue(false);
    setStorage({ persisted: vi.fn(), persist: denied, estimate: vi.fn() });
    expect(await requestPersistentStorage()).toBe(false);

    const failing = vi.fn().mockRejectedValue(new Error('blocked'));
    setStorage({ persisted: vi.fn(), persist: failing, estimate: vi.fn() });
    expect(await requestPersistentStorage()).toBe(false);

    setStorage({ persisted: vi.fn(), estimate: vi.fn() });
    expect(await requestPersistentStorage()).toBe(false);
  });

  it('formats byte sizes for the storage summary', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1024)).toBe('1.0 KB');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(10 * 1024 * 1024)).toBe('10.0 MB');
    expect(formatBytes(500 * 1024 * 1024 * 1024)).toBe('500 GB');
    expect(formatBytes(-1)).toBe('—');
    expect(formatBytes(Number.NaN)).toBe('—');
  });
});
