import { t } from '../i18n';

export interface RouteMeta {
  title: string;
  announcement: string;
}

function meta(
  titleKey:
    | 'common.routes.home'
    | 'common.routes.games'
    | 'common.routes.gameReview'
    | 'common.routes.liveAnalysis'
    | 'common.routes.puzzlePractice'
    | 'common.routes.puzzles'
    | 'common.routes.lessons'
    | 'common.routes.lesson'
    | 'common.routes.aiLesson'
    | 'common.routes.progress'
    | 'common.routes.settings'
    | 'common.routes.notFound',
): RouteMeta {
  return {
    title: `${t(`${titleKey}.title`)} · Chess Shinpo`,
    announcement: t(`${titleKey}.announcement`),
  };
}

export function routeMeta(pathname: string): RouteMeta {
  const path =
    pathname.length > 1 && pathname.endsWith('/') ? pathname.replace(/\/+$/, '') : pathname;
  if (path === '' || path === '/') return meta('common.routes.home');
  if (path === '/games') return meta('common.routes.games');
  if (path.startsWith('/games/')) return meta('common.routes.gameReview');
  if (path === '/analysis') return meta('common.routes.liveAnalysis');
  if (path === '/puzzles/play') return meta('common.routes.puzzlePractice');
  if (path === '/puzzles') return meta('common.routes.puzzles');
  if (path === '/lessons') return meta('common.routes.lessons');
  if (path.startsWith('/lessons/ai/')) return meta('common.routes.aiLesson');
  if (path.startsWith('/lessons/')) return meta('common.routes.lesson');
  if (path === '/progress') return meta('common.routes.progress');
  if (path === '/settings') return meta('common.routes.settings');
  return meta('common.routes.notFound');
}
