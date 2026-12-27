import type { CatalogShape } from '../../types';
import type en from '../en';
import common from './common';
import home from './home';
import games from './games';
import review from './review';
import importNs from './import';
import puzzles from './puzzles';
import coach from './coach';
import progress from './progress';
import settings from './settings';

const fr = {
  common,
  home,
  games,
  review,
  import: importNs,
  puzzles,
  coach,
  progress,
  settings,
} satisfies CatalogShape<typeof en>;

export default fr;
