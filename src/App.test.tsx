import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import App, { AppRoutes } from './App';
import { ThemeProvider } from './app/ThemeProvider';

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

  it('renders through the default App entry with BrowserRouter', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Welcome to Chess Shinpo' })).toBeInTheDocument();
  });
});
