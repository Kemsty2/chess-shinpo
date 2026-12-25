import { EmptyState } from '../components/ui/Feedback';
import { PageHeader } from '../components/ui/PageHeader';
import styles from './pages.module.css';

export function NotFoundPage() {
  return (
    <div className={styles.page}>
      <PageHeader overline="404" title="Page not found" description="That page does not exist." />
      <EmptyState
        title="Nothing here"
        description="Use the navigation to return to the study dashboard."
      />
    </div>
  );
}
