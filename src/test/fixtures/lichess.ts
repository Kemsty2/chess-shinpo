import type { LichessGameRecord } from '../../features/import/lichessMapper';

export const LICHESS_USER = 'thibault';

export const LICHESS_WIN_PGN = `[Event "rated blitz game"]
[Site "https://lichess.org/abc12345"]
[Date "2026.12.20"]
[Round "-"]
[White "Thibault"]
[Black "mohamed"]
[Result "1-0"]
[GameId "abc12345"]
[WhiteElo "1830"]
[BlackElo "1738"]
[TimeControl "300+3"]
[ECO "B20"]
[Opening "Sicilian Defense: Bowdler Attack"]
[Termination "Normal"]

1. e4 c5 2. Bc4 d6 1-0`;

export const LICHESS_LOSS_PGN = `[Event "rated rapid game"]
[Site "https://lichess.org/def67890"]
[Date "2026.12.21"]
[Round "-"]
[White "mohamed"]
[Black "Thibault"]
[Result "1-0"]
[GameId "def67890"]
[WhiteElo "1700"]
[BlackElo "1840"]
[TimeControl "600+0"]
[ECO "C20"]
[Opening "King's Pawn Game"]
[Termination "Normal"]

1. e4 e5 2. Qh5 Nc6 1-0`;

export const LICHESS_DRAW_PGN = `[Event "casual correspondence game"]
[Site "https://lichess.org/ghi24680"]
[Date "2026.12.22"]
[Round "-"]
[White "alice"]
[Black "Thibault"]
[Result "1/2-1/2"]
[GameId "ghi24680"]
[TimeControl "300/1"]
[Termination "Normal"]

1. Nf3 Nf6 1/2-1/2`;

export const LICHESS_CLASSICAL_PGN = `[Event "rated classical game"]
[Site "https://lichess.org/jkl13579"]
[Date "2026.12.23"]
[Round "-"]
[White "Thibault"]
[Black "bob"]
[Result "1-0"]
[GameId "jkl13579"]
[TimeControl "1800+0"]
[Termination "Normal"]

1. d4 d5 2. c4 e6 1-0`;

export function makeLichessRecord(overrides: Partial<LichessGameRecord> = {}): LichessGameRecord {
  return {
    id: 'abc12345',
    rated: true,
    variant: 'standard',
    speed: 'blitz',
    status: 'resign',
    createdAt: 1767225000000,
    lastMoveAt: 1767225600000,
    winner: 'white',
    opening: { eco: 'B20', name: 'Sicilian Defense: Bowdler Attack' },
    clock: { initial: 300, increment: 3 },
    players: {
      white: { user: { name: 'Thibault', id: 'thibault' }, rating: 1830 },
      black: { user: { name: 'mohamed', id: 'mohamed' }, rating: 1738 },
    },
    pgn: LICHESS_WIN_PGN,
    ...overrides,
  };
}

export const LICHESS_WIN = makeLichessRecord();

export const LICHESS_LOSS = makeLichessRecord({
  id: 'def67890',
  speed: 'rapid',
  status: 'mate',
  winner: 'white',
  createdAt: 1767311000000,
  lastMoveAt: 1767312000000,
  opening: { eco: 'C20', name: "King's Pawn Game" },
  clock: { initial: 600, increment: 0 },
  players: {
    white: { user: { name: 'mohamed', id: 'mohamed' }, rating: 1700 },
    black: { user: { name: 'Thibault', id: 'thibault' }, rating: 1840 },
  },
  pgn: LICHESS_LOSS_PGN,
});

export const LICHESS_DRAW = makeLichessRecord({
  id: 'ghi24680',
  rated: false,
  speed: 'correspondence',
  status: 'draw',
  winner: undefined,
  createdAt: 1767398400000,
  lastMoveAt: 1767398500000,
  opening: undefined,
  clock: undefined,
  players: {
    white: { user: { name: 'alice', id: 'alice' }, rating: 1500 },
    black: { user: { name: 'Thibault', id: 'thibault' }, rating: 1520 },
  },
  pgn: LICHESS_DRAW_PGN,
});

export const LICHESS_CLASSICAL = makeLichessRecord({
  id: 'jkl13579',
  speed: 'classical',
  status: 'outoftime',
  winner: 'white',
  createdAt: 1767484800000,
  lastMoveAt: 1767484900000,
  opening: { eco: 'D06', name: "Queen's Gambit" },
  clock: { initial: 1800, increment: 0 },
  players: {
    white: { user: { name: 'Thibault', id: 'thibault' }, rating: 1850 },
    black: { user: { name: 'bob', id: 'bob' }, rating: 1600 },
  },
  pgn: LICHESS_CLASSICAL_PGN,
});

export const LICHESS_RECORDS: LichessGameRecord[] = [
  LICHESS_WIN,
  LICHESS_LOSS,
  LICHESS_DRAW,
  LICHESS_CLASSICAL,
];

export const LICHESS_VARIANT = makeLichessRecord({
  id: 'variant1',
  variant: 'chess960',
  pgn: LICHESS_WIN_PGN.replace('abc12345', 'variant1'),
});

export const LICHESS_OPPONENT_ONLY = makeLichessRecord({
  id: 'other123',
  players: {
    white: { user: { name: 'someoneelse', id: 'someoneelse' }, rating: 1500 },
    black: { user: { name: 'anotherplayer', id: 'anotherplayer' }, rating: 1490 },
  },
});

export const LICHESS_NO_PGN = makeLichessRecord({ id: 'nopgn123', pgn: '' });

export const LICHESS_ABORTED = makeLichessRecord({
  id: 'abort123',
  status: 'aborted',
  winner: undefined,
  pgn: LICHESS_WIN_PGN.replace('abc12345', 'abort123').replace('[Result "1-0"]', '[Result "*"]'),
});

export const LICHESS_SKIPPED_RECORDS = [
  LICHESS_VARIANT,
  LICHESS_OPPONENT_ONLY,
  LICHESS_NO_PGN,
  LICHESS_ABORTED,
];

export function lichessNdjson(records: unknown[]): string {
  return records.map((record) => JSON.stringify(record)).join('\n');
}

export function lichessResponse(
  body: string,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  const lower = Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]),
  );
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => lower[name.toLowerCase()] ?? null },
    text: async () => body,
  } as unknown as Response;
}
