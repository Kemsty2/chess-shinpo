import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ChessShinpoDB } from '../../db/database';
import {
  makeAnalysis,
  makeCoachLesson,
  makeGame,
  makeGeneratedPuzzle,
  makeMove,
  makePuzzle,
  makePuzzleEvent,
} from '../../test/fixtures/puzzles';
import {
  BACKUP_APP,
  BACKUP_SCHEMA_VERSION,
  BackupError,
  applyBackup,
  backupFileName,
  clearAllData,
  createBackup,
  importBackupFile,
  MAX_BACKUP_BYTES,
  parseBackup,
  serializeBackup,
  summarizeBackup,
  type BackupFile,
} from './backup';

let db: ChessShinpoDB;

async function seed(db: ChessShinpoDB) {
  const game = makeGame({ uuid: 'game-1' });
  await db.profile.put({
    id: 'local',
    chesscomUsername: game.username,
    lastSyncedAt: 5000,
    updatedAt: 6000,
  });
  await db.games.put(game);
  await db.syncMonths.put({
    url: 'https://api.chess.com/pub/player/alexmorgan/games/2026/12',
    username: game.username,
    fetchedAt: 4000,
    gameCount: 1,
  });
  await db.analyses.put(makeAnalysis({ gameId: game.id }));
  await db.moveEvals.put(makeMove({ gameId: game.id }));
  await db.evalCache.put({
    key: 'fen|12',
    fen: 'fen',
    depth: 12,
    reachedDepth: 12,
    score: { type: 'cp', value: 10 },
    bestMove: 'e2e4',
    pv: ['e2e4'],
    createdAt: 1,
  });
  await db.puzzles.put(makePuzzle({ id: `${game.id}:9`, gameId: game.id }));
  await db.reviewEvents.add(
    makePuzzleEvent({ id: undefined, puzzleId: `${game.id}:9`, gameId: game.id }),
  );
  await db.settings.put({
    id: 'local',
    analysisDepth: 12,
    thresholds: { excellent: 2, inaccuracy: 10, mistake: 20, miss: 25, blunder: 30 },
    updatedAt: 7000,
  });
  return game;
}

beforeEach(() => {
  db = new ChessShinpoDB(`chess-shinpo-backup-${Math.random().toString(36).slice(2)}`);
});

afterEach(async () => {
  await db.delete();
});

function validBackup(overrides: Partial<BackupFile> = {}): BackupFile {
  return {
    app: BACKUP_APP,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: '2026-12-25T10:00:00.000Z',
    data: {
      profile: [],
      games: [],
      syncMonths: [],
      analyses: [],
      moveEvals: [],
      puzzles: [],
      reviewEvents: [],
      settings: [],
    },
    ...overrides,
  };
}

describe('createBackup and serializeBackup', () => {
  it('exports every user-data table with metadata and excludes the eval cache', async () => {
    const game = await seed(db);
    const backup = await createBackup(db, new Date('2026-12-25T10:00:00.000Z'));

    expect(backup.app).toBe('chess-shinpo');
    expect(backup.schemaVersion).toBe(1);
    expect(backup.exportedAt).toBe('2026-12-25T10:00:00.000Z');
    expect(backup.data.games).toHaveLength(1);
    expect(backup.data.games[0]?.id).toBe(game.id);
    expect(backup.data.profile).toHaveLength(1);
    expect(backup.data.syncMonths).toHaveLength(1);
    expect(backup.data.analyses).toHaveLength(1);
    expect(backup.data.moveEvals).toHaveLength(1);
    expect(backup.data.puzzles).toHaveLength(1);
    expect(backup.data.reviewEvents).toHaveLength(1);
    expect(backup.data.settings).toHaveLength(1);
    expect(Object.keys(backup.data)).not.toContain('evalCache');

    const text = serializeBackup(backup);
    expect(text).toContain('"app": "chess-shinpo"');
    expect(text).not.toContain('evalCache');
    expect(parseBackup(text)).toEqual(backup);
  });

  it('summarizes row counts', () => {
    expect(
      summarizeBackup(
        validBackup({
          data: {
            ...validBackup().data,
            games: [makeGame()],
            puzzles: [makePuzzle()],
            analyses: [makeAnalysis()],
          },
        }),
      ),
    ).toEqual({
      profile: 0,
      games: 1,
      syncMonths: 0,
      analyses: 1,
      moveEvals: 0,
      puzzles: 1,
      reviewEvents: 0,
      coachLessons: 0,
      settings: 0,
    });
    expect(summarizeBackup(validBackup()).games).toBe(0);
  });

  it('builds a dated backup filename', () => {
    expect(backupFileName(new Date('2026-12-25T23:30:00.000Z'))).toBe(
      'chess-shinpo-backup-2026-12-25.json',
    );
  });
});

describe('parseBackup validation', () => {
  it('rejects invalid JSON and non-backup documents', () => {
    expect(() => parseBackup('{not json')).toThrow(BackupError);
    expect(() => parseBackup('{not json')).toThrow('That file is not valid JSON.');
    expect(() => parseBackup('null')).toThrow('This file is not a Chess Shinpo backup.');
    expect(() => parseBackup('[]')).toThrow('This file is not a Chess Shinpo backup.');
    expect(() => parseBackup(JSON.stringify({ ...validBackup(), app: 'other' }))).toThrow(
      'This file is not a Chess Shinpo backup.',
    );
  });

  it('rejects unsupported backup versions and invalid export dates', () => {
    expect(() => parseBackup(JSON.stringify({ ...validBackup(), schemaVersion: 2 }))).toThrow(
      'This backup was created by a newer version of Chess Shinpo.',
    );
    expect(() => parseBackup(JSON.stringify({ ...validBackup(), schemaVersion: 0 }))).toThrow(
      'Unsupported backup version.',
    );
    expect(() => parseBackup(JSON.stringify({ ...validBackup(), schemaVersion: '1' }))).toThrow(
      'Unsupported backup version.',
    );
    expect(() =>
      parseBackup(JSON.stringify({ ...validBackup(), exportedAt: 'not-a-date' })),
    ).toThrow('This backup has an invalid export date.');
    expect(() => parseBackup(JSON.stringify({ ...validBackup(), exportedAt: 123 }))).toThrow(
      'This backup has an invalid export date.',
    );
  });

  it('rejects missing or malformed data sections', () => {
    expect(() => parseBackup(JSON.stringify({ ...validBackup(), data: null }))).toThrow(
      'This backup is missing its data section.',
    );
    expect(() =>
      parseBackup(JSON.stringify({ ...validBackup(), data: { ...validBackup().data, games: {} } })),
    ).toThrow('games must be a list in this backup.');
    expect(() =>
      parseBackup(
        JSON.stringify({ ...validBackup(), data: { ...validBackup().data, puzzles: 'none' } }),
      ),
    ).toThrow('puzzles must be a list in this backup.');
    expect(() =>
      parseBackup(
        JSON.stringify({ ...validBackup(), data: { ...validBackup().data, settings: 3 } }),
      ),
    ).toThrow('settings must be a list in this backup.');
  });

  it('rejects malformed profile and game rows', () => {
    const base = validBackup();
    expect(() =>
      parseBackup(
        JSON.stringify({
          ...base,
          data: {
            ...base.data,
            profile: [
              { id: 'local', chesscomUsername: 'alexmorgan', lastSyncedAt: null, updatedAt: 1 },
              { id: 'local', chesscomUsername: 'otheruser', lastSyncedAt: null, updatedAt: 2 },
            ],
          },
        }),
      ),
    ).toThrow('profile can contain at most one row.');
    expect(() =>
      parseBackup(
        JSON.stringify({
          ...base,
          data: {
            ...base.data,
            profile: [
              { id: 'local', chesscomUsername: 'bad name!', lastSyncedAt: null, updatedAt: 1 },
            ],
          },
        }),
      ),
    ).toThrow(/profile\[0\].*valid chess.com username/);
    expect(() =>
      parseBackup(
        JSON.stringify({
          ...base,
          data: {
            ...base.data,
            profile: [
              { id: 'other', chesscomUsername: 'alexmorgan', lastSyncedAt: null, updatedAt: 1 },
            ],
          },
        }),
      ),
    ).toThrow(/profile\[0\]/);

    const game = makeGame();
    for (const [patch, message] of [
      [{ userOutcome: 'drew' }, /games\[0\].*outcome/],
      [{ userColor: 'green' }, /games\[0\].*color/],
      [{ result: '2-0' }, /games\[0\].*result/],
      [{ timeClass: 'classic' }, /games\[0\].*time class/],
      [{ analysisStatus: 'running' }, /games\[0\].*analysis status/],
      [{ white: { username: 'a', rating: '1200', result: 'win' } }, /games\[0\].*white player/],
      [{ pgn: 42 }, /games\[0\].*pgn/],
      [{ rated: 'yes' }, /games\[0\].*rated/],
      [{ endTime: 'soon' }, /games\[0\].*end time/],
      [{ id: '' }, /games\[0\].*id/],
    ] as const) {
      expect(() =>
        parseBackup(
          JSON.stringify({
            ...base,
            data: { ...base.data, games: [{ ...game, ...patch }] },
          }),
        ),
      ).toThrow(message);
    }
    expect(() =>
      parseBackup(JSON.stringify({ ...base, data: { ...base.data, games: [null] } })),
    ).toThrow(/games\[0\]/);
  });

  it('rejects malformed sync month, analysis and move evaluation rows', () => {
    const base = validBackup();
    const month = {
      url: 'https://api.chess.com/pub/player/alexmorgan/games/2026/12',
      username: 'u',
      fetchedAt: 1,
      gameCount: 2,
    };
    expect(() =>
      parseBackup(
        JSON.stringify({
          ...base,
          data: { ...base.data, syncMonths: [{ ...month, gameCount: -1 }] },
        }),
      ),
    ).toThrow(/syncMonths\[0\].*game count/);
    expect(() =>
      parseBackup(
        JSON.stringify({
          ...base,
          data: { ...base.data, syncMonths: [{ ...month, url: 5 }] },
        }),
      ),
    ).toThrow(/syncMonths\[0\].*url/);

    const analysis = makeAnalysis();
    for (const [patch, message] of [
      [
        { thresholds: { excellent: 2, inaccuracy: 20, mistake: 10, miss: 20, blunder: 30 } },
        /analyses\[0\].*thresholds/,
      ],
      [{ status: 'paused' }, /analyses\[0\].*status/],
      [{ counts: { best: 1 } }, /analyses\[0\].*counts/],
      [{ analyzedMoves: -1 }, /analyses\[0\].*analyzed moves/],
      [{ accuracy: 'high' }, /analyses\[0\].*accuracy/],
      [{ completedAt: 'now' }, /analyses\[0\].*completed at/],
    ] as const) {
      expect(() =>
        parseBackup(
          JSON.stringify({
            ...base,
            data: { ...base.data, analyses: [{ ...analysis, ...patch }] },
          }),
        ),
      ).toThrow(message);
    }

    const move = makeMove();
    for (const [patch, message] of [
      [{ evalBefore: { type: 'pawn', value: 1 } }, /moveEvals\[0\].*evalBefore/],
      [{ evalAfter: { type: 'cp', value: 'big' } }, /moveEvals\[0\].*evalAfter/],
      [{ classification: 'invented' }, /moveEvals\[0\].*classification/],
      [{ tags: ['missed_capture', 'invented'] }, /moveEvals\[0\].*tags/],
      [{ bestLine: 'e2e4 e7e5' }, /moveEvals\[0\].*best line/],
      [{ color: 'x' }, /moveEvals\[0\].*color/],
      [{ ply: 0 }, /moveEvals\[0\].*ply/],
      [{ playedBest: 1 }, /moveEvals\[0\].*played best/],
      [{ cpLoss: null }, /moveEvals\[0\].*cp loss/],
      [{ bestMove: 7 }, /moveEvals\[0\].*best move/],
      [{ fenBefore: null }, /moveEvals\[0\].*FEN/],
    ] as const) {
      expect(() =>
        parseBackup(
          JSON.stringify({
            ...base,
            data: { ...base.data, moveEvals: [{ ...move, ...patch }] },
          }),
        ),
      ).toThrow(message);
    }
    // Optional bestLine and null bestMove are accepted.
    const parsed = parseBackup(
      JSON.stringify({
        ...base,
        data: {
          ...base.data,
          moveEvals: [{ ...move, bestLine: undefined, bestMove: null, bestMoveSan: null }],
        },
      }),
    );
    expect(parsed.data.moveEvals[0]?.bestLine).toBeUndefined();
    expect(parsed.data.moveEvals[0]?.bestMove).toBeNull();
  });

  it('rejects malformed puzzle, review event and settings rows', () => {
    const base = validBackup();
    const puzzle = makePuzzle();
    for (const [patch, message] of [
      [{ theme: 'smothered' }, /puzzles\[0\].*theme/],
      [{ themes: ['missed_capture', 'smothered'] }, /puzzles\[0\].*themes/],
      [{ sideToMove: 'x' }, /puzzles\[0\].*side to move/],
      [{ lastResult: 'skipped' }, /puzzles\[0\].*last result/],
      [{ bestLine: [1, 2] }, /puzzles\[0\].*best line/],
      [{ repetitions: -1 }, /puzzles\[0\].*repetitions/],
      [{ easeFactor: 'easy' }, /puzzles\[0\].*ease factor/],
      [{ dueAt: null }, /puzzles\[0\].*due date/],
    ] as const) {
      expect(() =>
        parseBackup(
          JSON.stringify({
            ...base,
            data: { ...base.data, puzzles: [{ ...puzzle, ...patch }] },
          }),
        ),
      ).toThrow(message);
    }

    const event = makePuzzleEvent();
    expect(() =>
      parseBackup(
        JSON.stringify({
          ...base,
          data: { ...base.data, reviewEvents: [{ ...event, result: 'maybe' }] },
        }),
      ),
    ).toThrow(/reviewEvents\[0\].*result/);
    expect(() =>
      parseBackup(
        JSON.stringify({
          ...base,
          data: { ...base.data, reviewEvents: [{ ...event, theme: 'nope' }] },
        }),
      ),
    ).toThrow(/reviewEvents\[0\].*theme/);
    expect(() =>
      parseBackup(
        JSON.stringify({
          ...base,
          data: { ...base.data, reviewEvents: [{ ...event, id: 'one' }] },
        }),
      ),
    ).toThrow(/reviewEvents\[0\].*id/);

    expect(() =>
      parseBackup(
        JSON.stringify({
          ...base,
          data: {
            ...base.data,
            settings: [
              {
                id: 'local',
                analysisDepth: 0,
                thresholds: { excellent: 2, inaccuracy: 10, mistake: 20, miss: 25, blunder: 30 },
                updatedAt: 1,
              },
            ],
          },
        }),
      ),
    ).toThrow(/settings\[0\].*depth/);
    expect(() =>
      parseBackup(
        JSON.stringify({
          ...base,
          data: {
            ...base.data,
            settings: [
              {
                id: 'local',
                analysisDepth: 12,
                thresholds: { excellent: 2, inaccuracy: 10, mistake: 20, miss: 25, blunder: 30 },
                updatedAt: 1,
              },
              {
                id: 'local',
                analysisDepth: 12,
                thresholds: { excellent: 2, inaccuracy: 10, mistake: 20, miss: 25, blunder: 30 },
                updatedAt: 2,
              },
            ],
          },
        }),
      ),
    ).toThrow('settings can contain at most one row.');
  });

  it('accepts legacy three-threshold and five-count rows', () => {
    const base = validBackup();
    const legacyThresholds = { inaccuracy: 5, mistake: 15, blunder: 40 };
    const parsed = parseBackup(
      JSON.stringify({
        ...base,
        data: {
          ...base.data,
          analyses: [
            {
              ...makeAnalysis(),
              thresholds: legacyThresholds,
              counts: { best: 2, good: 1, inaccuracy: 0, mistake: 0, blunder: 0 },
            },
          ],
          moveEvals: [{ ...makeMove(), classification: 'good' }],
          settings: [
            {
              id: 'local',
              analysisDepth: 12,
              thresholds: legacyThresholds,
              updatedAt: 1,
            },
          ],
        },
      }),
    );

    const expectedThresholds = {
      excellent: 2,
      inaccuracy: 5,
      mistake: 15,
      miss: 28,
      blunder: 40,
    };
    expect(parsed.data.analyses[0]?.thresholds).toEqual(expectedThresholds);
    expect(parsed.data.analyses[0]?.counts).toEqual({
      brilliant: 0,
      great: 0,
      tricky: 0,
      best: 2,
      excellent: 0,
      good: 1,
      book: 0,
      inaccuracy: 0,
      mistake: 0,
      miss: 0,
      blunder: 0,
    });
    expect(parsed.data.settings[0]?.thresholds).toEqual(expectedThresholds);
  });

  it('accepts Lichess links, source tags and legacy rows without a source', () => {
    const base = validBackup();
    const parsed = parseBackup(
      JSON.stringify({
        ...base,
        data: {
          ...base.data,
          profile: [
            {
              id: 'local',
              chesscomUsername: '',
              lichessUsername: 'thibault',
              lastSyncedAt: null,
              lichessLastSyncedAt: 123,
              updatedAt: 1,
            },
          ],
          games: [
            { ...makeGame(), source: 'lichess' },
            { ...makeGame(), source: 'pgn' },
            { ...makeGame(), source: undefined },
          ],
        },
      }),
    );

    expect(parsed.data.profile[0]).toEqual({
      id: 'local',
      chesscomUsername: '',
      lichessUsername: 'thibault',
      lastSyncedAt: null,
      lichessLastSyncedAt: 123,
      updatedAt: 1,
    });
    expect(parsed.data.games.map((game) => game.source)).toEqual(['lichess', 'pgn', undefined]);

    const normalized = parseBackup(
      JSON.stringify({
        ...base,
        data: {
          ...base.data,
          profile: [
            {
              id: 'local',
              chesscomUsername: ' AlexMorgan ',
              lichessUsername: ' Thibault ',
              lastSyncedAt: null,
              lichessLastSyncedAt: 456,
              updatedAt: 1,
            },
          ],
        },
      }),
    );
    expect(normalized.data.profile[0]).toMatchObject({
      chesscomUsername: 'alexmorgan',
      lichessUsername: 'thibault',
      lichessLastSyncedAt: 456,
    });
    const lichessTimestampWithoutAccount = parseBackup(
      JSON.stringify({
        ...base,
        data: {
          ...base.data,
          profile: [
            {
              id: 'local',
              chesscomUsername: 'alexmorgan',
              lastSyncedAt: null,
              lichessLastSyncedAt: 456,
              updatedAt: 1,
            },
          ],
        },
      }),
    );
    expect(lichessTimestampWithoutAccount.data.profile[0]?.lichessLastSyncedAt).toBeUndefined();
    const emptyLichess = parseBackup(
      JSON.stringify({
        ...base,
        data: {
          ...base.data,
          profile: [
            {
              id: 'local',
              chesscomUsername: 'alexmorgan',
              lichessUsername: '   ',
              lastSyncedAt: null,
              updatedAt: 1,
            },
          ],
        },
      }),
    );
    expect(emptyLichess.data.profile[0]?.lichessUsername).toBeUndefined();

    for (const [patch, message] of [
      [{ lichessUsername: 'bad name!' }, /profile\[0\].*Lichess username/],
      [{ lichessLastSyncedAt: 'later' }, /profile\[0\].*last synced/],
    ] as const) {
      expect(() =>
        parseBackup(
          JSON.stringify({
            ...base,
            data: {
              ...base.data,
              profile: [
                {
                  id: 'local',
                  chesscomUsername: 'alexmorgan',
                  lichessUsername: 'thibault',
                  lastSyncedAt: null,
                  updatedAt: 1,
                  ...patch,
                },
              ],
            },
          }),
        ),
      ).toThrow(message);
    }
    expect(() =>
      parseBackup(
        JSON.stringify({
          ...base,
          data: { ...base.data, games: [{ ...makeGame(), source: 'puzzle' }] },
        }),
      ),
    ).toThrow(/games\[0\].*source/);
    for (const badUrl of ['javascript:alert(1)', 'https://evil.example/game', 'data:text/html,x']) {
      expect(() =>
        parseBackup(
          JSON.stringify({
            ...base,
            data: { ...base.data, games: [{ ...makeGame(), url: badUrl }] },
          }),
        ),
      ).toThrow(/games\[0\].*url/);
      expect(() =>
        parseBackup(
          JSON.stringify({
            ...base,
            data: {
              ...base.data,
              syncMonths: [{ url: badUrl, username: 'alexmorgan', fetchedAt: 1, gameCount: 1 }],
            },
          }),
        ),
      ).toThrow(/syncMonths\[0\].*url/);
    }
  });

  it('strips unknown fields and preserves valid rows', () => {
    const base = validBackup();
    const game = { ...makeGame(), injected: 'nope' };
    const parsed = parseBackup(
      JSON.stringify({
        ...base,
        extraRoot: true,
        data: {
          ...base.data,
          games: [game],
          reviewEvents: [{ ...makePuzzleEvent(), id: undefined }],
        },
      }),
    );
    expect(Object.keys(parsed).sort()).toEqual(['app', 'data', 'exportedAt', 'schemaVersion']);
    expect(parsed.data.games[0]).not.toHaveProperty('injected');
    expect(parsed.data.reviewEvents[0]?.id).toBeUndefined();
  });
});

describe('applyBackup and clearAllData', () => {
  it('replaces local data transactionally and clears the eval cache', async () => {
    await seed(db);
    const source = new ChessShinpoDB(`chess-shinpo-source-${Math.random().toString(36).slice(2)}`);
    try {
      const game = await seed(source);
      const backup = await createBackup(source, new Date('2026-12-25T10:00:00.000Z'));
      const counts = await applyBackup(backup, db);
      expect(counts.games).toBe(1);
      expect(counts.puzzles).toBe(1);

      expect(await db.games.count()).toBe(1);
      expect((await db.games.get(game.id))?.id).toBe(game.id);
      expect(await db.profile.count()).toBe(1);
      expect(await db.syncMonths.count()).toBe(1);
      expect(await db.analyses.count()).toBe(1);
      expect(await db.moveEvals.count()).toBe(1);
      expect(await db.puzzles.count()).toBe(1);
      expect(await db.reviewEvents.count()).toBe(1);
      expect(await db.settings.count()).toBe(1);
      expect(await db.evalCache.count()).toBe(0);
    } finally {
      await source.delete();
    }

    // A second apply replaces the first backup's rows rather than merging.
    await applyBackup(validBackup(), db);
    expect(await db.games.count()).toBe(0);
    expect(await db.profile.count()).toBe(0);
    expect(await db.settings.count()).toBe(0);
  });

  it('re-validates objects passed to applyBackup', async () => {
    const bad = validBackup();
    bad.data.games = [{ id: 'broken' } as never];
    await expect(applyBackup(bad, db)).rejects.toThrow(BackupError);
  });

  it('clears every local table including cache and settings', async () => {
    await seed(db);
    await clearAllData(db);
    expect(await db.profile.count()).toBe(0);
    expect(await db.games.count()).toBe(0);
    expect(await db.syncMonths.count()).toBe(0);
    expect(await db.analyses.count()).toBe(0);
    expect(await db.moveEvals.count()).toBe(0);
    expect(await db.evalCache.count()).toBe(0);
    expect(await db.puzzles.count()).toBe(0);
    expect(await db.reviewEvents.count()).toBe(0);
    expect(await db.coachLessons.count()).toBe(0);
    expect(await db.settings.count()).toBe(0);
  });
});

describe('generated coach data', () => {
  it('round-trips generated puzzles and coach lessons and accepts legacy backups', async () => {
    const translations = {
      en: {
        title: 'Finish the attack',
        summary: 'You miss forced mates.',
        concept: 'Check every check first.',
        tips: ['Scan checks.', 'Verify escapes.'],
      },
      fr: {
        title: 'Terminer l’attaque',
        summary: 'Vous manquez les mats forcés.',
        concept: 'Vérifiez d’abord tous les échecs.',
        tips: ['Passez en revue les échecs.', 'Vérifiez les cases de fuite.'],
      },
    };
    const lesson = makeCoachLesson({ id: 'coach:lesson-1', gameId: 'game-1', translations });
    const puzzle = makeGeneratedPuzzle({
      id: 'generated:mate1',
      lessonId: lesson.id,
      translations: {
        en: { title: 'Back rank mate', explanation: 'The back rank is weak: Ra8 is checkmate.' },
        fr: { title: 'Mat du couloir', explanation: 'La rangée du fond est faible.' },
      },
    });
    await db.coachLessons.put(lesson);
    await db.puzzles.put(puzzle);

    const backup = await createBackup(db, new Date('2026-12-25T10:00:00.000Z'));
    expect(backup.data.coachLessons).toEqual([lesson]);
    const parsed = parseBackup(serializeBackup(backup));
    expect(parsed.data.puzzles[0]).toMatchObject({
      id: 'generated:mate1',
      origin: 'generated',
      lessonId: lesson.id,
      title: 'Back rank mate',
      explanation: 'The back rank is weak: Ra8 is checkmate.',
      difficulty: 'easy',
    });
    expect(parsed.data.coachLessons).toEqual([lesson]);
    expect(parsed.data.coachLessons?.[0]?.gameId).toBe('game-1');
    expect(parsed.data.coachLessons?.[0]?.translations?.fr?.title).toBe('Terminer l’attaque');
    expect(parsed.data.puzzles[0]?.translations?.fr?.title).toBe('Mat du couloir');
    expect(summarizeBackup(parsed)).toMatchObject({ puzzles: 1, coachLessons: 1 });

    const legacy = validBackup();
    delete legacy.data.coachLessons;
    expect(parseBackup(serializeBackup(legacy)).data.coachLessons).toEqual([]);

    const counts = await applyBackup(parsed, db);
    expect(counts).toMatchObject({ puzzles: 1, coachLessons: 1 });
    expect(await db.puzzles.get('generated:mate1')).toMatchObject({ origin: 'generated' });
    expect(await db.coachLessons.get(lesson.id)).toEqual(lesson);
  });

  it('rejects malformed translation maps', () => {
    const lesson = makeCoachLesson({
      id: 'coach:bad',
      translations: {
        fr: {
          title: '',
          summary: 'Résumé',
          concept: 'Notion',
          tips: [],
        },
      },
    });
    const backup = {
      app: 'chess-shinpo' as const,
      schemaVersion: 1,
      exportedAt: '2026-12-25T10:00:00.000Z',
      data: { ...validBackup().data, coachLessons: [lesson] },
    };
    expect(() => parseBackup(JSON.stringify(backup))).toThrow(BackupError);

    const puzzle = makeGeneratedPuzzle({
      id: 'generated:bad',
      translations: {
        fr: { title: 'Titre', explanation: 42 as unknown as string },
      },
    });
    const puzzleBackup = {
      app: 'chess-shinpo' as const,
      schemaVersion: 1,
      exportedAt: '2026-12-25T10:00:00.000Z',
      data: { ...validBackup().data, puzzles: [puzzle] },
    };
    expect(() => parseBackup(JSON.stringify(puzzleBackup))).toThrow(BackupError);
  });
});

describe('importBackupFile', () => {
  it('reads and validates a backup file', async () => {
    const text = serializeBackup(validBackup());
    const file = new File([text], 'backup.json', { type: 'application/json' });
    const parsed = await importBackupFile(file);
    expect(parsed.app).toBe('chess-shinpo');
    expect(parsed.data.games).toEqual([]);
  });

  it('rejects oversized and malformed files', async () => {
    const big = new File(['{}'], 'huge.json', { type: 'application/json' });
    Object.defineProperty(big, 'size', { value: MAX_BACKUP_BYTES + 1 });
    await expect(importBackupFile(big)).rejects.toThrow('That backup is too large (max 25 MB).');

    const bad = new File(['not json'], 'bad.json', { type: 'application/json' });
    await expect(importBackupFile(bad)).rejects.toThrow('That file is not valid JSON.');
  });
});
