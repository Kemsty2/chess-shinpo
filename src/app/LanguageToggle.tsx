import { IconButton } from '../components/ui/IconButton';
import { GlobeIcon } from '../components/ui/icons';
import { useI18n, type Locale, type TranslationKey } from '../i18n';

const SWITCH_LABEL_KEY: Record<Locale, TranslationKey> = {
  en: 'common.language.switchToEnglish',
  fr: 'common.language.switchToFrench',
};

export function LanguageToggle() {
  const { locale, setLocale, locales, t } = useI18n();
  const currentIndex = locales.findIndex((option) => option.code === locale);
  const next = locales[(currentIndex + 1) % locales.length] ?? locales[0];
  const nextLocale = next.code;

  return (
    <IconButton
      label={t(SWITCH_LABEL_KEY[nextLocale])}
      variant="outline"
      onClick={() => setLocale(nextLocale)}
    >
      <GlobeIcon />
    </IconButton>
  );
}
