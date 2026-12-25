import { IconButton } from '../components/ui/IconButton';
import { MoonIcon, SunIcon } from '../components/ui/icons';
import { useTheme } from './useTheme';

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const nextTheme = theme === 'dark' ? 'light' : 'dark';

  return (
    <IconButton
      label={`Switch to ${nextTheme} theme`}
      variant="outline"
      size="sm"
      onClick={toggleTheme}
    >
      {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
    </IconButton>
  );
}
