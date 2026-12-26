export interface RouteMeta {
  title: string;
  announcement: string;
}

export function routeMeta(pathname: string): RouteMeta {
  const path =
    pathname.length > 1 && pathname.endsWith('/') ? pathname.replace(/\/+$/, '') : pathname;
  if (path === '' || path === '/') {
    return { title: 'Home · Chess Shinpo', announcement: 'Home page' };
  }
  if (path === '/games') {
    return { title: 'Games · Chess Shinpo', announcement: 'Games page' };
  }
  if (path.startsWith('/games/')) {
    return { title: 'Game review · Chess Shinpo', announcement: 'Game review' };
  }
  if (path === '/analysis') {
    return { title: 'Live analysis · Chess Shinpo', announcement: 'Live analysis' };
  }
  if (path === '/puzzles/play') {
    return { title: 'Puzzle practice · Chess Shinpo', announcement: 'Puzzle practice' };
  }
  if (path === '/puzzles') {
    return { title: 'Puzzles · Chess Shinpo', announcement: 'Puzzles page' };
  }
  if (path === '/lessons') {
    return { title: 'Lessons · Chess Shinpo', announcement: 'Lessons page' };
  }
  if (path.startsWith('/lessons/')) {
    return { title: 'Lesson · Chess Shinpo', announcement: 'Lesson detail' };
  }
  if (path === '/progress') {
    return { title: 'Progress · Chess Shinpo', announcement: 'Progress page' };
  }
  if (path === '/settings') {
    return { title: 'Settings · Chess Shinpo', announcement: 'Settings page' };
  }
  return { title: 'Page not found · Chess Shinpo', announcement: 'Page not found' };
}
