import { Chess } from 'chess.js';

/** Standard starting position FEN used to scope opening-book detection. */
export const STANDARD_START_FEN = new Chess().fen();

/**
 * Compact curated opening book: common opening lines in SAN, used to label
 * theoretical opening moves as "Book" without shipping a full ECO database.
 */
const BOOK_LINES: readonly (readonly string[])[] = [
  // 1. e4 e5
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Be7'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Bc5'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6'],
  ['e4', 'e5', 'Nf3', 'Nf6'],
  ['e4', 'e5', 'Nf3', 'd6'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4'],
  ['e4', 'e5', 'f4', 'exf4'],
  ['e4', 'e5', 'Bc4', 'Nf6'],
  ['e4', 'e5', 'Nc3', 'Nf6'],
  ['e4', 'e5', 'd4', 'exd4'],
  // 1. e4 c5 — Sicilian
  ['e4', 'c5', 'Nf3', 'd6'],
  ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3'],
  ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6'],
  ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
  ['e4', 'c5', 'Nf3', 'Nc6'],
  ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4'],
  ['e4', 'c5', 'Nf3', 'e6'],
  ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4'],
  ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4', 'a6'],
  ['e4', 'c5', 'c3'],
  ['e4', 'c5', 'c3', 'Nf6'],
  ['e4', 'c5', 'Nc3', 'Nc6'],
  ['e4', 'c5', 'Nc3', 'Nc6', 'g3'],
  // French, Caro-Kann, Scandinavian, Alekhine, Pirc, Modern
  ['e4', 'e6', 'd4', 'd5'],
  ['e4', 'e6', 'd4', 'd5', 'Nc3'],
  ['e4', 'e6', 'd4', 'd5', 'Nd2'],
  ['e4', 'e6', 'd4', 'd5', 'e5'],
  ['e4', 'e6', 'd4', 'd5', 'exd5', 'exd5'],
  ['e4', 'c6', 'd4', 'd5'],
  ['e4', 'c6', 'd4', 'd5', 'Nc3'],
  ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4'],
  ['e4', 'c6', 'd4', 'd5', 'e5'],
  ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5'],
  ['e4', 'd5', 'exd5', 'Qxd5'],
  ['e4', 'd5', 'exd5', 'Nf6'],
  ['e4', 'Nf6', 'e5', 'Nd5'],
  ['e4', 'd6', 'd4', 'Nf6'],
  ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6'],
  ['e4', 'g6', 'd4', 'Bg7'],
  // 1. d4
  ['d4', 'd5'],
  ['d4', 'd5', 'c4'],
  ['d4', 'd5', 'c4', 'e6'],
  ['d4', 'd5', 'c4', 'c6'],
  ['d4', 'd5', 'c4', 'dxc4'],
  ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6'],
  ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5'],
  ['d4', 'd5', 'Nf3', 'Nf6'],
  ['d4', 'd5', 'Bf4'],
  ['d4', 'Nf6'],
  ['d4', 'Nf6', 'c4'],
  ['d4', 'Nf6', 'c4', 'g6'],
  ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7'],
  ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6'],
  ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5'],
  ['d4', 'Nf6', 'c4', 'e6'],
  ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'],
  ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6'],
  ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'd5'],
  ['d4', 'Nf6', 'c4', 'c5'],
  ['d4', 'Nf6', 'c4', 'c5', 'd5', 'e6'],
  ['d4', 'Nf6', 'c4', 'c5', 'd5', 'b5'],
  ['d4', 'Nf6', 'Bg5'],
  ['d4', 'f5'],
  // 1. c4, 1. Nf3 and flank openings
  ['c4', 'e5'],
  ['c4', 'e5', 'Nc3', 'Nf6'],
  ['c4', 'c5'],
  ['c4', 'c5', 'Nf3', 'Nc6'],
  ['c4', 'Nf6'],
  ['c4', 'Nf6', 'Nc3', 'e6'],
  ['c4', 'e6', 'Nc3', 'd5'],
  ['Nf3', 'd5'],
  ['Nf3', 'd5', 'd4', 'Nf6'],
  ['Nf3', 'd5', 'g3'],
  ['Nf3', 'Nf6', 'c4'],
  ['g3', 'd5', 'Bg2'],
  ['b3', 'e5', 'Bb2'],
  ['f4', 'd5', 'Nf3'],
];

function prefixKey(moves: readonly string[]): string {
  return moves.join(' ');
}

const BOOK_PREFIXES = new Set<string>();
for (const line of BOOK_LINES) {
  for (let length = 1; length <= line.length; length += 1) {
    BOOK_PREFIXES.add(prefixKey(line.slice(0, length)));
  }
}

/** True when the exact SAN move prefix appears in the built-in opening book. */
export function isBookSequence(moves: readonly string[]): boolean {
  return moves.length > 0 && BOOK_PREFIXES.has(prefixKey(moves));
}

/**
 * Returns a per-ply flag marking theoretical opening moves for a game. Games
 * that do not start from the standard position never receive book labels.
 */
export function computeBookMoves(
  sanMoves: readonly string[],
  startFen: string = STANDARD_START_FEN,
): boolean[] {
  if (startFen !== STANDARD_START_FEN) return sanMoves.map(() => false);
  const flags: boolean[] = [];
  const prefix: string[] = [];
  for (const san of sanMoves) {
    prefix.push(san);
    flags.push(BOOK_PREFIXES.has(prefixKey(prefix)));
  }
  return flags;
}

export { BOOK_LINES };
