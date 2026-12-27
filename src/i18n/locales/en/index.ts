import common from './common';
import home from './home';
import games from './games';
import review from './review';
import importNs from './import';
import puzzles from './puzzles';
import coach from './coach';
import progress from './progress';
import settings from './settings';

const en = {
  common,
  home,
  games,
  review,
  import: importNs,
  puzzles,
  coach,
  progress,
  settings,
} as const;

export default en;
