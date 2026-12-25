import { vi } from 'vitest';
import type { ChesscomGameRecord } from '../../features/import/gameMapper';

export const USERNAME = 'alexmorgan';

export const ARCHIVE_OCT = 'https://api.chess.com/pub/player/alexmorgan/games/2026/10';
export const ARCHIVE_NOV = 'https://api.chess.com/pub/player/alexmorgan/games/2026/11';
export const ARCHIVE_DEC = 'https://api.chess.com/pub/player/alexmorgan/games/2026/12';
export const ARCHIVES = [ARCHIVE_OCT, ARCHIVE_NOV, ARCHIVE_DEC];

export const PROXY_ARCHIVE_OCT = '/api/chesscom/player/alexmorgan/games/2026/10';
export const PROXY_ARCHIVE_NOV = '/api/chesscom/player/alexmorgan/games/2026/11';
export const PROXY_ARCHIVE_DEC = '/api/chesscom/player/alexmorgan/games/2026/12';
export const PROXY_ARCHIVES = [PROXY_ARCHIVE_OCT, PROXY_ARCHIVE_NOV, PROXY_ARCHIVE_DEC];
export const PROXY_ARCHIVES_URL = '/api/chesscom/player/alexmorgan/games/archives';

export const ITALIAN_PGN = `[Event "Live Chess"]
[Site "Chess.com"]
[Date "2026.12.20"]
[Round "-"]
[White "alexmorgan"]
[Black "danielk"]
[Result "0-1"]
[ECO "C50"]
[ECOUrl "https://www.chess.com/openings/Italian-Game-Giuoco-Piano"]
[WhiteElo "1200"]
[BlackElo "1320"]
[TimeControl "600"]
[Termination "danielk won by resignation"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. Bxf7+?? Kxf7 6. d4 exd4 7. cxd4 Bb4
8. Nc3 Bxc3 9. bxc3 d5 10. exd5 Qxd5 11. O-O Qd6 0-1`;

export const SCHOLARS_PGN = `[Event "Live Chess"]
[Site "Chess.com"]
[Date "2026.12.21"]
[White "alexmorgan"]
[Black "priyas"]
[Result "1-0"]
[ECO "C20"]
[ECOUrl "https://www.chess.com/openings/Kings-Pawn-Opening"]
[WhiteElo "1201"]
[BlackElo "1180"]
[TimeControl "600"]
[Termination "priyas won by resignation"]

1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0`;

export const DRAW_PGN = `[Event "Live Chess"]
[Site "Chess.com"]
[Date "2026.12.22"]
[White "marco"]
[Black "alexmorgan"]
[Result "1/2-1/2"]
[WhiteElo "1240"]
[BlackElo "1202"]
[TimeControl "60"]
[Termination "Game drawn by repetition"]

1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 1/2-1/2`;

export function makeRecord(overrides: Partial<ChesscomGameRecord> = {}): ChesscomGameRecord {
  return {
    url: 'https://www.chess.com/game/live/1001',
    pgn: ITALIAN_PGN,
    time_control: '600',
    end_time: 1767225600,
    rated: true,
    uuid: 'game-loss-1',
    time_class: 'blitz',
    rules: 'chess',
    eco: 'https://www.chess.com/openings/Italian-Game-Giuoco-Piano',
    white: { username: 'alexmorgan', rating: 1200, result: 'resigned' },
    black: { username: 'danielk', rating: 1320, result: 'win' },
    ...overrides,
  };
}

export const GAME_LOSS = makeRecord();

export const GAME_WIN = makeRecord({
  uuid: 'game-win-2',
  url: 'https://www.chess.com/game/live/1002',
  pgn: SCHOLARS_PGN,
  end_time: 1767312000,
  time_class: 'rapid',
  eco: 'https://www.chess.com/openings/Kings-Pawn-Opening',
  white: { username: 'alexmorgan', rating: 1201, result: 'win' },
  black: { username: 'priyas', rating: 1180, result: 'checkmated' },
});

export const GAME_DRAW = makeRecord({
  uuid: 'game-draw-3',
  url: 'https://www.chess.com/game/live/1003',
  pgn: DRAW_PGN,
  end_time: 1767398400,
  time_control: '60',
  time_class: 'bullet',
  eco: 'https://www.chess.com/openings/Reti-Opening',
  white: { username: 'marco', rating: 1240, result: 'agreed' },
  black: { username: 'alexmorgan', rating: 1202, result: 'agreed' },
});

export const OPPONENT_ONLY_GAME = makeRecord({
  uuid: 'game-other-4',
  url: 'https://www.chess.com/game/live/1004',
  white: { username: 'someoneelse', rating: 1500, result: 'win' },
  black: { username: 'anotherplayer', rating: 1490, result: 'resigned' },
});

export const VARIANT_GAME = makeRecord({
  uuid: 'game-variant-5',
  url: 'https://www.chess.com/game/live/1005',
  rules: 'chess960',
  time_class: 'rapid',
});

export const MISSING_PGN_GAME = makeRecord({
  uuid: 'game-broken-6',
  url: 'https://www.chess.com/game/live/1006',
  pgn: '',
});

export const MONTH_RECORDS: ChesscomGameRecord[] = [
  GAME_LOSS,
  GAME_WIN,
  GAME_DRAW,
  OPPONENT_ONLY_GAME,
  VARIANT_GAME,
  MISSING_PGN_GAME,
];

export interface FakeResponseOptions {
  headers?: Record<string, string>;
  jsonError?: boolean;
}

export function fakeResponse(
  body: unknown,
  status = 200,
  options: FakeResponseOptions = {},
): Response {
  const headers = Object.fromEntries(
    Object.entries(options.headers ?? {}).map(([key, value]) => [key.toLowerCase(), value]),
  );
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) => headers[name.toLowerCase()] ?? null,
    },
    json: async () => {
      if (options.jsonError) throw new Error('Invalid JSON');
      return body;
    },
  } as unknown as Response;
}

export function createFetchMock(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
): typeof fetch {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    return handler(url, init);
  }) as unknown as typeof fetch;
}
