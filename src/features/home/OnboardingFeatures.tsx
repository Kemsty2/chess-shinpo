import type { ComponentType, SVGProps } from 'react';
import { BoardIcon, BookIcon, ProgressIcon, PuzzleIcon } from '../../components/ui/icons';
import { useI18n, type TranslationKey } from '../../i18n';
import styles from './HomeWidgets.module.css';

interface Feature {
  titleKey: TranslationKey;
  textKey: TranslationKey;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
}

const FEATURES: Feature[] = [
  {
    titleKey: 'home.features.review.title',
    textKey: 'home.features.review.text',
    Icon: BoardIcon,
  },
  {
    titleKey: 'home.features.puzzles.title',
    textKey: 'home.features.puzzles.text',
    Icon: PuzzleIcon,
  },
  {
    titleKey: 'home.features.lessons.title',
    textKey: 'home.features.lessons.text',
    Icon: BookIcon,
  },
  {
    titleKey: 'home.features.progress.title',
    textKey: 'home.features.progress.text',
    Icon: ProgressIcon,
  },
];

export function OnboardingFeatures() {
  const { t } = useI18n();
  return (
    <section className={styles.featuresSection} aria-labelledby="feature-highlights-heading">
      <div className={styles.featuresHead}>
        <span className={styles.kicker}>{t('home.features.kicker')}</span>
        <h2 id="feature-highlights-heading" className={styles.sectionTitle}>
          {t('home.features.title')}
        </h2>
      </div>
      <ul className={styles.featuresGrid} aria-label={t('home.features.listLabel')}>
        {FEATURES.map(({ titleKey, textKey, Icon }) => (
          <li key={titleKey} className={styles.featureTile}>
            <span className={styles.featureIcon}>
              <Icon />
            </span>
            <h3 className={styles.featureTitle}>{t(titleKey)}</h3>
            <p className={styles.featureText}>{t(textKey)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
