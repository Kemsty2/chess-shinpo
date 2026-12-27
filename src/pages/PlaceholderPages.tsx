import { useI18n } from '../i18n';
import { EmptyState } from '../components/ui/Feedback';
import { LinkButton } from '../components/ui/LinkButton';
import { PageHeader } from '../components/ui/PageHeader';
import styles from './pages.module.css';

export function NotFoundPage() {
  const { t } = useI18n();
  return (
    <div className={styles.page}>
      <PageHeader
        overline={t('common.notFound.overline')}
        title={t('common.notFound.title')}
        description={t('common.notFound.description')}
      />
      <EmptyState
        title={t('common.notFound.emptyTitle')}
        description={t('common.notFound.emptyDescription')}
        action={
          <LinkButton to="/" variant="secondary">
            {t('review.back.backToHome')}
          </LinkButton>
        }
      />
    </div>
  );
}
