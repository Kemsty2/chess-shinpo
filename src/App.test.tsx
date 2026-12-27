import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import App, { AppRoutes } from './App';
import { APP_VERSION, APP_VERSION_STORAGE_KEY } from './app/appVersion';
import { ThemeProvider } from './app/ThemeProvider';
import { LOCALE_STORAGE_KEY } from './i18n';

function renderAt(path = '/') {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </ThemeProvider>,
  );
}

describe('App shell', () => {
  it('renders the home dashboard and both navigations', async () => {
    renderAt('/');

    expect(screen.getByRole('heading', { name: 'Welcome to Chess Shinpo' })).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: 'Turn your last game into your next lesson.' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Local-only')).toBeInTheDocument();
    expect(screen.queryByText('Build progress')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Import & replay' })).not.toBeInTheDocument();

    const primaryNav = screen.getByRole('navigation', { name: 'Primary' });
    expect(within(primaryNav).getByRole('link', { name: 'Home' })).toBeInTheDocument();
    expect(within(primaryNav).getByRole('link', { name: 'Games' })).toBeInTheDocument();
    expect(within(primaryNav).getByRole('link', { name: 'Practice' })).toBeInTheDocument();
    expect(within(primaryNav).getByRole('link', { name: 'Progress' })).toBeInTheDocument();

    const mobileNav = document.querySelector<HTMLElement>('nav[aria-label="Primary mobile"]');
    expect(mobileNav).not.toBeNull();
    expect(
      within(mobileNav!).getByRole('link', { name: 'Home', hidden: true }),
    ).toBeInTheDocument();

    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute(
      'href',
      '#main-content',
    );
    expect(screen.getByRole('link', { name: /Chess Shinpo/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
  });

  it('shows no update notice on a first visit and records the current version', () => {
    renderAt('/');

    expect(screen.queryByText(/was updated from/)).not.toBeInTheDocument();
    expect(window.localStorage.getItem(APP_VERSION_STORAGE_KEY)).toBe(APP_VERSION);
  });

  it('announces and dismisses an update after a version change', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(APP_VERSION_STORAGE_KEY, '0.0.1');

    renderAt('/');

    const notice = screen.getByText(`Chess Shinpo was updated from 0.0.1 to ${APP_VERSION}.`);
    expect(notice.closest('[role="status"]')).not.toBeNull();
    expect(window.localStorage.getItem(APP_VERSION_STORAGE_KEY)).toBe(APP_VERSION);

    await user.click(screen.getByRole('button', { name: 'Dismiss update notice' }));
    expect(screen.queryByText(/was updated from/)).not.toBeInTheDocument();
  });

  it('updates the document title and route announcer when navigating', async () => {
    const user = userEvent.setup();
    const { container } = renderAt('/');

    expect(document.title).toBe('Home · Chess Shinpo');
    const announcer = container.querySelector<HTMLElement>('[data-route-announcer]');
    expect(announcer).toHaveTextContent('');

    const primaryNav = screen.getByRole('navigation', { name: 'Primary' });
    await user.click(within(primaryNav).getByRole('link', { name: 'Games' }));
    expect(document.title).toBe('Games · Chess Shinpo');
    expect(announcer).toHaveTextContent('Games page');

    await user.click(screen.getByRole('link', { name: 'Settings' }));
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(document.title).toBe('Settings · Chess Shinpo');
    expect(announcer).toHaveTextContent('Settings page');
  });

  it('jumps to the top instantly when the route changes, even with smooth scrolling', async () => {
    const user = userEvent.setup();
    renderAt('/');
    const root = document.documentElement;
    root.style.scrollBehavior = 'smooth';
    const scrollTo = vi.mocked(window.scrollTo);
    scrollTo.mockClear();
    let behaviorDuringScroll: string | undefined;
    scrollTo.mockImplementationOnce(() => {
      behaviorDuringScroll = root.style.scrollBehavior;
    });

    try {
      const primaryNav = screen.getByRole('navigation', { name: 'Primary' });
      await user.click(within(primaryNav).getByRole('link', { name: 'Games' }));

      expect(scrollTo).toHaveBeenCalledWith(0, 0);
      expect(behaviorDuringScroll).toBe('auto');
      expect(root.style.scrollBehavior).toBe('smooth');
    } finally {
      root.style.scrollBehavior = '';
    }
  });

  it('takes over history scroll restoration while the shell is mounted', () => {
    let value: ScrollRestoration = 'auto';
    Object.defineProperty(window.history, 'scrollRestoration', {
      configurable: true,
      get: () => value,
      set: (next: ScrollRestoration) => {
        value = next;
      },
    });
    try {
      const { unmount } = renderAt('/');
      expect(value).toBe('manual');
      unmount();
      expect(value).toBe('auto');
    } finally {
      Reflect.deleteProperty(window.history, 'scrollRestoration');
    }
  });

  it('navigates between pages from the top and bottom navigation', async () => {
    const user = userEvent.setup();
    renderAt('/');

    const primaryNav = screen.getByRole('navigation', { name: 'Primary' });

    await user.click(within(primaryNav).getByRole('link', { name: 'Games' }));
    expect(screen.getByRole('heading', { name: 'Your games' })).toBeInTheDocument();
    expect(await screen.findByLabelText('Chess.com username')).toBeInTheDocument();

    await user.click(within(primaryNav).getByRole('link', { name: 'Practice' }));
    expect(screen.getByRole('heading', { name: 'Your puzzles' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'No puzzles yet' })).toBeInTheDocument();

    await user.click(within(primaryNav).getByRole('link', { name: 'Progress' }));
    expect(screen.getByRole('heading', { name: 'Your progress' })).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: 'No progress data yet' }),
    ).toBeInTheDocument();

    await user.click(within(primaryNav).getByRole('link', { name: 'Home' }));
    expect(screen.getByRole('heading', { name: 'Welcome to Chess Shinpo' })).toBeInTheDocument();
    expect(await screen.findByLabelText('Chess.com username')).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /Chess Shinpo/ }));
    expect(screen.getByRole('heading', { name: 'Welcome to Chess Shinpo' })).toBeInTheDocument();
  });

  it('marks Practice as current on lessons routes in both navigations', () => {
    renderAt('/lessons');

    const primaryNav = screen.getByRole('navigation', { name: 'Primary' });
    expect(within(primaryNav).getByRole('link', { name: 'Practice' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(primaryNav).getByRole('link', { name: 'Games' })).not.toHaveAttribute(
      'aria-current',
    );

    const mobileNav = document.querySelector<HTMLElement>('nav[aria-label="Primary mobile"]');
    expect(
      within(mobileNav!).getByRole('link', { name: 'Practice', hidden: true }),
    ).toHaveAttribute('aria-current', 'page');
  });

  it('renders the not-found page for unknown routes', () => {
    renderAt('/does-not-exist');
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Nothing here' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/');
  });

  it('toggles the theme from the app header', async () => {
    const user = userEvent.setup();
    renderAt('/');

    await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }));
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');

    await user.click(screen.getByRole('button', { name: 'Switch to light theme' }));
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
  });

  it('switches language from the header on any page and persists it', async () => {
    const user = userEvent.setup();
    renderAt('/games');
    expect(await screen.findByRole('heading', { name: 'Your games' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Switch to French' }));

    expect(await screen.findByRole('heading', { name: 'Vos parties' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('fr');
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('fr');

    await user.click(screen.getByRole('button', { name: 'Passer en anglais' }));

    expect(await screen.findByRole('heading', { name: 'Your games' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en');
  });

  it('renders through the default App entry with BrowserRouter', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Welcome to Chess Shinpo' })).toBeInTheDocument();
  });
});
