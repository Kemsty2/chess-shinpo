import { useLiveQuery } from 'dexie-react-hooks';
import { getSettings } from '../../db/settingsRepositories';
import { DEFAULT_SETTINGS, type AppSettings } from './model';

export interface UseSettingsResult {
  settings: AppSettings;
  loaded: boolean;
}

export function useSettings(): UseSettingsResult {
  const settings = useLiveQuery(async () => getSettings(), []);
  if (settings === undefined) {
    return { settings: DEFAULT_SETTINGS, loaded: false };
  }
  return { settings, loaded: true };
}
