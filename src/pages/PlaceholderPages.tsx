import { ProgressIcon, PuzzleIcon } from '../components/ui/icons';
import { EmptyState } from '../components/ui/Feedback';
import { PageHeader } from '../components/ui/PageHeader';
import styles from './pages.module.css';

export function PuzzlesPage() {
  return (
    <div className={styles.page}>
      <PageHeader
        overline="Practice"
        title="Your puzzles"
        description="Puzzles generated from the exact positions you got wrong, scheduled for review."
      />
      <EmptyState
        icon={<PuzzleIcon />}
        title="No puzzles yet"
        description="Puzzles from your own mistakes will appear here after your first game is analyzed."
      />
    </div>
  );
}

export function ProgressPage() {
  return (
    <div className={styles.page}>
      <PageHeader
        overline="Trends"
        title="Your progress"
        description="Track accuracy, blunder rate by phase, and mastery across your mistake themes."
      />
      <EmptyState
        icon={<ProgressIcon />}
        title="No progress data yet"
        description="Accuracy trends and theme mastery will appear once you have analyzed a few games."
      />
    </div>
  );
}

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
