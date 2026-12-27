import { useRef, useState, type KeyboardEvent } from 'react';
import { cx } from '../../components/ui/cx';
import type { ProfileEntity } from '../../db/database';
import { useI18n, type TranslationKey } from '../../i18n';
import { LichessSyncPanel } from './LichessSyncPanel';
import { PgnImportPanel } from './PgnImportPanel';
import { SyncPanel } from './SyncPanel';
import type { ImportActionProps } from './importShared';
import styles from './SyncPanel.module.css';

type ImportTab = 'chesscom' | 'lichess' | 'pgn';

const TABS: Array<{ id: ImportTab; labelKey: TranslationKey }> = [
  { id: 'chesscom', labelKey: 'import.tabs.chesscom' },
  { id: 'lichess', labelKey: 'import.tabs.lichess' },
  { id: 'pgn', labelKey: 'import.tabs.pgn' },
];

export interface ImportPanelProps extends ImportActionProps {
  profile: ProfileEntity | null;
  /**
   * `onboarding` is reserved for the first-run Home card; it no longer
   * auto-focuses the username field so mobile keyboards do not open on load.
   */
  variant?: 'default' | 'onboarding';
}

export function ImportPanel({
  profile,
  variant = 'default',
  analyzeGameId = null,
  browseLabel,
  onOpenGame,
  onBrowseLibrary,
  onImported,
  onBusyChange,
}: ImportPanelProps) {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<ImportTab>('chesscom');
  const tabRefs = useRef<Partial<Record<ImportTab, HTMLButtonElement | null>>>({});

  const selectTab = (next: ImportTab) => {
    setActiveTab(next);
    tabRefs.current[next]?.focus();
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, current: ImportTab) => {
    const index = TABS.findIndex((tab) => tab.id === current);
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % TABS.length;
    if (event.key === 'ArrowLeft') nextIndex = (index - 1 + TABS.length) % TABS.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = TABS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const next = TABS[nextIndex];
    if (next) selectTab(next.id);
  };

  const shared: ImportActionProps = {
    analyzeGameId,
    browseLabel: browseLabel ?? t('import.actions.viewLibrary'),
    onOpenGame,
    onBrowseLibrary,
    onImported,
    onBusyChange,
  };

  return (
    <div
      className={cx(styles.importPanel, variant === 'onboarding' && styles.importPanelOnboarding)}
    >
      <div className={styles.tabs} role="tablist" aria-label={t('import.importPanel.sourceLabel')}>
        {TABS.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(node) => {
                tabRefs.current[tab.id] = node;
              }}
              type="button"
              role="tab"
              id={`import-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`import-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              className={styles.tab}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(event) => handleTabKeyDown(event, tab.id)}
            >
              {t(tab.labelKey)}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id="import-panel-chesscom"
        aria-labelledby="import-tab-chesscom"
        hidden={activeTab !== 'chesscom'}
      >
        <SyncPanel profile={profile} {...shared} />
      </div>
      <div
        role="tabpanel"
        id="import-panel-lichess"
        aria-labelledby="import-tab-lichess"
        hidden={activeTab !== 'lichess'}
      >
        <LichessSyncPanel profile={profile} {...shared} />
      </div>
      <div
        role="tabpanel"
        id="import-panel-pgn"
        aria-labelledby="import-tab-pgn"
        hidden={activeTab !== 'pgn'}
      >
        <PgnImportPanel {...shared} />
      </div>
    </div>
  );
}
