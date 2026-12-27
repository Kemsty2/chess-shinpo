import { IconButton } from '../components/ui/IconButton';
import { MoonIcon, SunIcon } from '../components/ui/icons';
import { useI18n } from '../i18n';
import { useTheme } from './useTheme';

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const { t } = useI18n();
  const label = theme === 'dark' ? t('common.theme.switchToLight') : t('common.theme.switchToDark');

  return (
    <IconButton label={label} variant="outline" onClick={toggleTheme}>
      {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
    </IconButton>
  );
}
