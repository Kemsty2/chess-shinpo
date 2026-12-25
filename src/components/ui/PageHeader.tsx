import styles from './ui.module.css';

export interface PageHeaderProps {
  overline?: string;
  title: string;
  description?: string;
}

export function PageHeader({ overline, title, description }: PageHeaderProps) {
  return (
    <header className={styles.pageHeader}>
      {overline && <span className={styles.pageOverline}>{overline}</span>}
      <h1 className={styles.pageTitle}>{title}</h1>
      {description && <p className={styles.pageDescription}>{description}</p>}
    </header>
  );
}
