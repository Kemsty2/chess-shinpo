import { useEffect, useRef, useState } from 'react';
import { errorMessage } from './errorMessage';
import { getStorageStatus, requestPersistentStorage, type StorageStatus } from './storage';

export const PERSIST_GRANTED_NOTICE =
  'Persistent storage is on. Your data is less likely to be cleared automatically.';
export const PERSIST_DECLINED_NOTICE =
  'The browser declined persistent storage. Export a backup to keep your data safe.';

export interface PersistentStorageState {
  status: StorageStatus | null;
  busy: boolean;
  notice: string | null;
  error: string | null;
  setNotice: (notice: string | null) => void;
  setError: (error: string | null) => void;
  requestPersist: () => Promise<void>;
}

/**
 * Shared persistent-storage status and permission request used by the Settings
 * storage section and the Home "Keep your data" card.
 */
export function usePersistentStorage(): PersistentStorageState {
  const [status, setStatus] = useState<StorageStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    let active = true;
    void getStorageStatus().then((next) => {
      if (active) setStatus(next);
    });
    return () => {
      active = false;
      mountedRef.current = false;
    };
  }, []);

  const requestPersist = async () => {
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const granted = await requestPersistentStorage();
      const next = await getStorageStatus();
      if (!mountedRef.current) return;
      setStatus(next);
      setNotice(granted ? PERSIST_GRANTED_NOTICE : PERSIST_DECLINED_NOTICE);
    } catch (persistError) {
      if (mountedRef.current) {
        setError(errorMessage(persistError, 'Could not request persistent storage.'));
      }
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  };

  return { status, busy, notice, error, setNotice, setError, requestPersist };
}
