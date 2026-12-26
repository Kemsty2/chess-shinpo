import type { ComponentType, SVGProps } from 'react';
import { BoardIcon, BookIcon, ProgressIcon, PuzzleIcon } from '../../components/ui/icons';
import styles from './HomeWidgets.module.css';

interface Feature {
  title: string;
  text: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
}

const FEATURES: Feature[] = [
  {
    title: 'Game review',
    text: 'Stockfish scores every move locally and flags the exact mistakes that decided the game.',
    Icon: BoardIcon,
  },
  {
    title: 'Own-game puzzles',
    text: 'Every blunder and mistake becomes a puzzle scheduled for spaced review.',
    Icon: PuzzleIcon,
  },
  {
    title: 'Theme lessons',
    text: 'See the pattern behind repeated errors with examples from your games.',
    Icon: BookIcon,
  },
  {
    title: 'Progress trends',
    text: 'Track accuracy, blunder rate by phase, and mastery over time.',
    Icon: ProgressIcon,
  },
];

export function OnboardingFeatures() {
  return (
    <section className={styles.featuresSection} aria-labelledby="feature-highlights-heading">
      <div className={styles.featuresHead}>
        <span className={styles.kicker}>Inside Chess Shinpo</span>
        <h2 id="feature-highlights-heading" className={styles.sectionTitle}>
          Everything you need to improve
        </h2>
      </div>
      <ul className={styles.featuresGrid} aria-label="Feature highlights">
        {FEATURES.map(({ title, text, Icon }) => (
          <li key={title} className={styles.featureTile}>
            <span className={styles.featureIcon}>
              <Icon />
            </span>
            <h3 className={styles.featureTitle}>{title}</h3>
            <p className={styles.featureText}>{text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
