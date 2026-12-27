import { useEffect, useRef, useState } from 'react';
import { subscribeLocale, t } from '../../i18n';
import { errorMessage } from './errorMessage';
import { getStorageStatus, requestPersistentStorage, type StorageStatus } from './storage';

export let PERSIST_GRANTED_NOTICE = t('settings.storage.notices.granted');
export let PERSIST_DECLINED_NOTICE = t('settings.storage.notices.declined');
subscribeLocale(() => {
  PERSIST_GRANTED_NOTICE = t('settings.storage.notices.granted');
  PERSIST_DECLINED_NOTICE = t('settings.storage.notices.declined');
});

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
      setNotice(
        granted ? t('settings.storage.notices.granted') : t('settings.storage.notices.declined'),
      );
    } catch (persistError) {
      if (mountedRef.current) {
        setError(errorMessage(persistError, t('settings.storage.errors.request')));
      }
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  };

  return { status, busy, notice, error, setNotice, setError, requestPersist };
}
