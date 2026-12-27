import styles from './Logo.module.css';

export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <span className={styles.mark} style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 24 24">
        <path className={styles.rhombus} d="M12 2.4 18 6.4 12 10.4 6 6.4Z" />
        <path className={styles.rhombusAccent} d="M12 8 18 12 12 16 6 12Z" />
        <path className={styles.rhombusSoft} d="M12 13.6 18 17.6 12 21.6 6 17.6Z" />
      </svg>
    </span>
  );
}

export function Logo() {
  return (
    <span className={styles.logo}>
      <LogoMark />
      <span className={styles.wordmark}>Chess Shinpo</span>
    </span>
  );
}
