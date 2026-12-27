/**
 * Normalizes requests that Vercel routes to dynamic API function files.
 *
 * For `api/lichess/games/user/[username].ts`, Vercel appends the matched route
 * parameter (`username`) to the query string for the function. That internal
 * parameter must not be mistaken for an allowlisted upstream query parameter by
 * the shared Lichess proxy. Client-supplied unexpected values are preserved so
 * the proxy still rejects them.
 */
export function stripVercelRouteUsername(request: Request): Request {
  const url = new URL(request.url);
  const pathUsername = url.pathname.slice(url.pathname.lastIndexOf('/') + 1);
  const routeValues = url.searchParams.getAll('username');
  url.searchParams.delete('username');

  const isInternalParam =
    routeValues.length === 0 || (routeValues.length === 1 && routeValues[0] === pathUsername);
  if (!isInternalParam) {
    for (const value of routeValues) url.searchParams.append('username', value);
  }

  return new Request(url, { method: request.method, headers: request.headers });
}
