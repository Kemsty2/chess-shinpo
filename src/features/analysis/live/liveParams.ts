import type { Orientation } from '../../../components/chess/board-utils';
import { t } from '../../../i18n';
import { normalizeFen } from '../fen';

export const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export type AnalysisSource = 'game' | 'puzzle';

export interface BuildAnalysisHrefOptions {
  fen: string;
  orientation?: Orientation;
  from?: AnalysisSource;
  gameId?: string;
}

export interface LiveAnalysisLocation {
  initialFen: string;
  fenWasInvalid: boolean;
  initialLabel: string;
  orientation: Orientation;
  backHref: string;
  backLabel: string;
}

/** Builds the shareable URL for the live analysis board. */
export function buildAnalysisHref({
  fen,
  orientation = 'white',
  from,
  gameId,
}: BuildAnalysisHrefOptions): string {
  const params = new URLSearchParams();
  params.set('fen', fen);
  params.set('orientation', orientation);
  if (from) params.set('from', from);
  if (from === 'game' && gameId) params.set('gameId', gameId);
  return `/analysis?${params.toString()}`;
}

/**
 * Reads the initial position, board orientation and safe back link from the
 * analysis route query. Invalid FENs fall back to the starting position.
 */
export function parseLiveAnalysisQuery(params: URLSearchParams): LiveAnalysisLocation {
  const rawFen = params.get('fen')?.trim() ?? '';
  const normalized = rawFen === '' ? null : normalizeFen(rawFen);
  const fenWasInvalid = rawFen !== '' && normalized === null;
  const initialFen = normalized === null ? STARTING_FEN : rawFen;

  const rawOrientation =
    params.get('orientation') ?? params.get('orient') ?? params.get('side') ?? '';
  const orientation: Orientation = rawOrientation === 'black' ? 'black' : 'white';

  const from = params.get('from');
  const gameId = params.get('gameId')?.trim() ?? '';
  const fromGame = from === 'game' && gameId !== '';
  const fromPuzzle = from === 'puzzle';
  const initialLabel =
    initialFen === STARTING_FEN
      ? t('review.live.startingPosition')
      : fromGame
        ? t('review.live.gamePosition')
        : fromPuzzle
          ? t('review.live.puzzlePosition')
          : t('review.live.customPosition');
  if (fromGame) {
    return {
      initialFen,
      fenWasInvalid,
      initialLabel,
      orientation,
      backHref: `/games/${encodeURIComponent(gameId)}`,
      backLabel: t('review.back.backToGame'),
    };
  }
  if (fromPuzzle) {
    return {
      initialFen,
      fenWasInvalid,
      initialLabel,
      orientation,
      backHref: '/puzzles/play',
      backLabel: t('review.back.backToPuzzles'),
    };
  }
  return {
    initialFen,
    fenWasInvalid,
    initialLabel,
    orientation,
    backHref: '/',
    backLabel: t('review.back.backToHome'),
  };
}
