import { describe, expect, it } from 'vitest';
import { stripVercelRouteUsername } from './vercel-request';

describe('stripVercelRouteUsername', () => {
  it('removes the route username parameter while preserving allowlisted query params', () => {
    const cleaned = stripVercelRouteUsername(
      new Request('https://chess.example/api/lichess/games/user/Thibault?max=1&username=Thibault'),
    );

    const url = new URL(cleaned.url);
    expect(url.searchParams.get('max')).toBe('1');
    expect(url.searchParams.has('username')).toBe(false);
    expect(url.pathname).toBe('/api/lichess/games/user/Thibault');
  });

  it('preserves client-supplied mismatched or duplicate username values for allowlist rejection', () => {
    const mismatched = new URL(
      stripVercelRouteUsername(
        new Request(
          'https://chess.example/api/lichess/games/user/Thibault?max=1&username=someone-else',
        ),
      ).url,
    );
    expect(mismatched.searchParams.get('username')).toBe('someone-else');

    const duplicate = new URL(
      stripVercelRouteUsername(
        new Request(
          'https://chess.example/api/lichess/games/user/Thibault?username=Thibault&username=Thibault',
        ),
      ).url,
    );
    expect(duplicate.searchParams.getAll('username')).toHaveLength(2);
  });
});
