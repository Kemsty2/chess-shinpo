import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ChessShinpoDB } from '../../db/database';
import { makePuzzle, MATE_IN_ONE_FEN } from '../../test/fixtures/puzzles';
import {
  buildCoachLesson,
  buildGeneratedPuzzles,
  buildGenerationRequest,
  existingPuzzleFens,
  generateCoachBatch,
  hashString,
  parseGenerationResponse,
  pickRandomMoveCounts,
  requestCoachGeneration,
  resolveMoveCounts,
  type GenerateCoachOptions,
} from './generate';
import { CoachError, type CoachGenerationResponse } from './types';
import { buildWeaknessProfile } from './weaknessProfile';

const responsePayload: CoachGenerationResponse = {
  lesson: {
    title: 'Finish the attack',
    summary: 'You miss forced mates.',
    concept: 'Check every check first.',
    tips: ['Scan checks.', 'Verify escape squares.'],
    theme: 'missed_mate',
  },
  puzzles: [
    {
      theme: 'missed_mate',
      fen: MATE_IN_ONE_FEN,
      moveCount: 1,
      solution: ['a1a8'],
      title: 'Back rank mate',
      explanation: 'Ra8 is checkmate.',
      difficulty: 'easy',
    },
  ],
};

function options(
  profile = buildWeaknessProfile({ games: [], analyses: [], moveEvals: [] }),
): GenerateCoachOptions {
  return {
    count: 1,
    moveCounts: [1],
    themes: ['missed_mate'],
    locale: 'en',
    profile: { ...profile, analyzedGames: 3, totalGames: 4, weakThemes: ['missed_mate'] },
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('buildGenerationRequest', () => {
  it('normalizes themes and strips UI-only profile fields', () => {
    const profile = buildWeaknessProfile({ games: [], analyses: [], moveEvals: [] });
    const request = buildGenerationRequest({
      count: 2,
      moveCounts: [2, 5],
      themes: ['missed_mate', 'missed_mate', 'unknown' as never],
      locale: 'fr',
      profile,
    });
    expect(request.count).toBe(2);
    expect(request.locale).toBe('fr');
    expect(request.locales).toEqual(['en', 'fr']);
    expect(request.moveCounts).toEqual([2, 5]);
    expect(request.themes).toEqual(['missed_mate']);
    expect('weakThemes' in request.profile).toBe(false);

    const fallback = buildGenerationRequest({
      count: 0,
      moveCounts: [1],
      themes: [],
      locale: 'en',
      profile,
    });
    expect(fallback.count).toBe(1);
    expect(fallback.moveCounts).toHaveLength(1);
    expect(fallback.moveCounts[0]).toBeGreaterThanOrEqual(1);
    expect(fallback.moveCounts[0]).toBeLessThanOrEqual(5);
    expect(fallback.themes).toEqual(['positional']);
  });

  it('picks random move counts between 1 and 5 and clamps overrides', () => {
    const randoms = [0, 0.2, 0.4, 0.6, 0.8];
    let index = 0;
    const random = (): number => randoms[index++] ?? 0;
    expect(pickRandomMoveCounts(5, random)).toEqual([1, 2, 3, 4, 5]);
    expect(pickRandomMoveCounts(3, () => 0.999)).toEqual([5, 5, 5]);
    expect(resolveMoveCounts({ count: 3, moveCounts: [0, 9, 3] }, () => 0)).toEqual([1, 5, 3]);
    expect(resolveMoveCounts({ count: 2 }, () => 0.4)).toEqual([3, 3]);
  });
});

describe('parseGenerationResponse', () => {
  it('parses a valid response and rejects malformed ones', () => {
    const parsed = parseGenerationResponse(responsePayload);
    expect(parsed.puzzles).toHaveLength(1);
    expect(parsed.lesson.title).toBe('Finish the attack');

    expect(() => parseGenerationResponse(null)).toThrow(CoachError);
    expect(() => parseGenerationResponse({ lesson: responsePayload.lesson, puzzles: [] })).toThrow(
      CoachError,
    );
    expect(() =>
      parseGenerationResponse({
        ...responsePayload,
        lesson: { ...responsePayload.lesson, tips: [] },
      }),
    ).toThrow(CoachError);
    expect(
      parseGenerationResponse({
        lesson: responsePayload.lesson,
        puzzles: [{ ...responsePayload.puzzles[0], difficulty: 'nightmare' }],
      }).puzzles[0]?.difficulty,
    ).toBe('medium');
  });

  it('parses localized translations and can fall back to them for primary text', () => {
    const lessonFr = {
      title: 'Terminer l’attaque',
      summary: 'Vous manquez les mats forcés.',
      concept: 'Vérifiez d’abord tous les échecs.',
      tips: ['Passez en revue les échecs.', 'Vérifiez les cases de fuite.'],
    };
    const puzzleFr = {
      title: 'Mat du couloir',
      explanation: 'Ra8 est mat.',
    };
    const parsed = parseGenerationResponse({
      lesson: {
        theme: 'missed_mate',
        title: responsePayload.lesson.title,
        summary: responsePayload.lesson.summary,
        concept: responsePayload.lesson.concept,
        tips: responsePayload.lesson.tips,
        translations: {
          en: {
            title: responsePayload.lesson.title,
            summary: responsePayload.lesson.summary,
            concept: responsePayload.lesson.concept,
            tips: responsePayload.lesson.tips,
          },
          fr: lessonFr,
          de: { title: 'ignored' },
        },
      },
      puzzles: [
        {
          ...responsePayload.puzzles[0],
          translations: {
            en: {
              title: responsePayload.puzzles[0]?.title,
              explanation: responsePayload.puzzles[0]?.explanation,
            },
            fr: puzzleFr,
          },
        },
      ],
    });
    expect(parsed.lesson.translations?.fr).toEqual(lessonFr);
    expect(parsed.lesson.translations && 'de' in parsed.lesson.translations).toBe(false);
    expect(parsed.puzzles[0]?.translations?.fr).toEqual(puzzleFr);

    const translationOnly = parseGenerationResponse({
      lesson: { theme: 'missed_mate', translations: { fr: lessonFr } },
      puzzles: [
        {
          theme: 'missed_mate',
          fen: MATE_IN_ONE_FEN,
          moveCount: 1,
          solution: ['a1a8'],
          translations: { fr: puzzleFr },
        },
      ],
    });
    expect(translationOnly.lesson.title).toBe('Terminer l’attaque');
    expect(translationOnly.lesson.tips).toEqual(lessonFr.tips);
    expect(translationOnly.puzzles[0]?.title).toBe('Mat du couloir');
    expect(translationOnly.puzzles[0]?.explanation).toBe('Ra8 est mat.');
    expect(translationOnly.puzzles[0]?.difficulty).toBe('medium');
  });
});

describe('requestCoachGeneration', () => {
  it('maps HTTP failures to typed CoachError codes', async () => {
    const cases: Array<[number, string | null, string]> = [
      [503, 'llm_not_configured', 'llm_not_configured'],
      [429, 'llm_rate_limited', 'llm_rate_limited'],
      [504, 'llm_timeout', 'llm_timeout'],
      [400, 'invalid_request', 'invalid_request'],
      [502, 'llm_invalid_response', 'llm_invalid_response'],
      [502, 'llm_upstream_error', 'llm_upstream_error'],
      [500, null, 'llm_upstream_error'],
      [418, null, 'request_failed'],
    ];
    for (const [status, error, code] of cases) {
      const fetchImpl = (async () =>
        jsonResponse(error === null ? {} : { error }, status)) as unknown as typeof fetch;
      await expect(requestCoachGeneration(options(), fetchImpl)).rejects.toMatchObject({ code });
    }
  });

  it('handles network errors and invalid success bodies', async () => {
    const offline = (async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    await expect(requestCoachGeneration(options(), offline)).rejects.toMatchObject({
      code: 'network_error',
    });

    const badJson = (async () =>
      new Response('not json', { status: 200 })) as unknown as typeof fetch;
    await expect(requestCoachGeneration(options(), badJson)).rejects.toMatchObject({
      code: 'llm_invalid_response',
    });

    const nonJsonError = (async () =>
      new Response('nope', { status: 502 })) as unknown as typeof fetch;
    await expect(requestCoachGeneration(options(), nonJsonError)).rejects.toMatchObject({
      code: 'llm_upstream_error',
    });
  });
});

describe('buildGeneratedPuzzles', () => {
  it('validates candidates, deduplicates positions and builds generated entities', () => {
    const response = parseGenerationResponse({
      lesson: responsePayload.lesson,
      puzzles: [
        responsePayload.puzzles[0],
        { ...responsePayload.puzzles[0], title: 'Duplicate FEN' },
        {
          ...responsePayload.puzzles[0],
          fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
          solution: ['e2e4'],
          theme: 'positional',
          title: 'Legal move',
        },
        { ...responsePayload.puzzles[0], fen: 'bad fen', title: 'Bad fen' },
      ],
    });
    const built = buildGeneratedPuzzles(
      response,
      { themes: ['missed_mate'] },
      new Set<string>(),
      'coach:l1',
      5000,
    );
    const withTranslations = buildGeneratedPuzzles(
      parseGenerationResponse({
        ...responsePayload,
        puzzles: [
          {
            ...responsePayload.puzzles[0],
            translations: {
              en: { title: 'Back rank mate', explanation: 'Ra8 is checkmate.' },
              fr: { title: 'Mat du couloir', explanation: 'Ra8 est mat.' },
            },
          },
        ],
      }),
      { themes: ['missed_mate'] },
      new Set<string>(),
      'coach:l1',
      5000,
    );
    expect(withTranslations.puzzles[0]?.translations?.fr).toEqual({
      title: 'Mat du couloir',
      explanation: 'Ra8 est mat.',
    });

    expect(built.puzzles).toHaveLength(2);
    const [mate, positional] = built.puzzles;
    expect(mate).toMatchObject({
      origin: 'generated',
      gameId: 'generated',
      lessonId: 'coach:l1',
      theme: 'missed_mate',
      tags: ['missed_mate'],
      bestMove: 'a1a8',
      bestMoveSan: 'Ra8#',
      bestLine: ['a1a8'],
      title: 'Back rank mate',
      explanation: 'Ra8 is checkmate.',
      difficulty: 'easy',
      dueAt: 5000,
      playedMove: '',
      classification: 'best',
    });
    expect(mate?.id.startsWith('generated:')).toBe(true);
    expect(positional?.tags).toEqual([]);
    expect(positional?.themes).toEqual(['positional']);
    expect(built.skipped.map((entry) => entry.reason)).toEqual([
      'duplicate_position',
      'invalid_fen',
    ]);
  });

  it('skips a puzzle whose position matches an existing game puzzle', () => {
    const gamePuzzle = makePuzzle({ fen: MATE_IN_ONE_FEN });
    const built = buildGeneratedPuzzles(
      parseGenerationResponse(responsePayload),
      { themes: ['missed_mate'] },
      existingPuzzleFens([gamePuzzle]),
      'coach:l1',
      5000,
    );
    expect(built.puzzles).toHaveLength(0);
    expect(built.skipped).toEqual([{ index: 0, reason: 'duplicate_position' }]);
  });
});

describe('buildCoachLesson', () => {
  it('creates a lesson linked to its puzzle ids', () => {
    const lesson = buildCoachLesson(
      responsePayload.lesson,
      ['generated:1'],
      { moveCount: 1, analyzedGames: 3, locale: 'fr' },
      9000,
    );
    expect(lesson).toMatchObject({
      title: 'Finish the attack',
      theme: 'missed_mate',
      puzzleIds: ['generated:1'],
      moveCount: 1,
      analyzedGames: 3,
      locale: 'fr',
      createdAt: 9000,
    });
    expect(lesson.id.startsWith('coach:')).toBe(true);
    expect(lesson.gameId).toBeUndefined();

    const translated = buildCoachLesson(
      {
        ...responsePayload.lesson,
        translations: {
          en: {
            title: responsePayload.lesson.title,
            summary: responsePayload.lesson.summary,
            concept: responsePayload.lesson.concept,
            tips: responsePayload.lesson.tips,
          },
          fr: {
            title: 'Terminer l’attaque',
            summary: 'Vous manquez les mats forcés.',
            concept: 'Vérifiez d’abord tous les échecs.',
            tips: ['Passez en revue les échecs.', 'Vérifiez les cases de fuite.'],
          },
        },
      },
      ['generated:1'],
      { moveCount: 1, analyzedGames: 3, locale: 'en' },
      9000,
    );
    expect(translated.translations?.fr?.title).toBe('Terminer l’attaque');

    const gameLesson = buildCoachLesson(
      responsePayload.lesson,
      ['generated:1'],
      { moveCount: 1, analyzedGames: 1, locale: 'en', gameId: 'game-42' },
      9000,
    );
    expect(gameLesson.gameId).toBe('game-42');
    expect(gameLesson.translations).toBeUndefined();
  });
});

describe('generateCoachBatch', () => {
  let db: ChessShinpoDB;
  beforeEach(() => {
    db = new ChessShinpoDB(`coach-generate-${Math.random().toString(36).slice(2)}`);
  });
  afterEach(async () => {
    await db.delete();
  });

  it('requests puzzles and saves the lesson and valid puzzles', async () => {
    let capturedBody = '';
    const fetchImpl = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      capturedBody = String(init?.body);
      return jsonResponse(responsePayload);
    }) as unknown as typeof fetch;
    const result = await generateCoachBatch(options(), db, { fetchImpl, now: 7000 });
    expect(result.puzzles).toHaveLength(1);
    expect(result.lesson.id).toBe(result.puzzles[0]?.lessonId);
    expect(result.lesson.puzzleIds).toEqual([result.puzzles[0]?.id]);
    expect(result.skipped).toEqual([]);
    expect(await db.puzzles.count()).toBe(1);
    expect(await db.coachLessons.count()).toBe(1);
    const sent = JSON.parse(capturedBody) as {
      locale: string;
      locales: string[];
      themes: string[];
      moveCounts: number[];
    };
    expect(sent.locale).toBe('en');
    expect(sent.locales).toEqual(['en', 'fr']);
    expect(sent.themes).toEqual(['missed_mate']);
    expect(sent.moveCounts).toEqual([1]);
  });

  it('links a saved lesson to a source game without sending the game id to the LLM', async () => {
    let capturedBody = '';
    const fetchImpl = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      capturedBody = String(init?.body);
      return jsonResponse(responsePayload);
    }) as unknown as typeof fetch;
    const result = await generateCoachBatch({ ...options(), gameId: 'game-42' }, db, {
      fetchImpl,
      now: 8000,
    });

    expect(result.lesson.gameId).toBe('game-42');
    expect(await db.coachLessons.get(result.lesson.id)).toMatchObject({ gameId: 'game-42' });
    expect(JSON.parse(capturedBody)).not.toHaveProperty('gameId');
  });

  it('rejects invalid counts and batches without legal puzzles', async () => {
    const fetchImpl = (async () => jsonResponse(responsePayload)) as unknown as typeof fetch;
    await expect(
      generateCoachBatch({ ...options(), count: 0 }, db, { fetchImpl }),
    ).rejects.toMatchObject({ code: 'invalid_request' });

    const existing = makePuzzle({ fen: MATE_IN_ONE_FEN });
    await db.puzzles.put(existing);
    await expect(generateCoachBatch(options(), db, { fetchImpl, now: 1 })).rejects.toMatchObject({
      code: 'no_valid_puzzles',
    });
    expect(await db.coachLessons.count()).toBe(0);
  });
});

it('keeps the hash deterministic', () => {
  expect(hashString('abc')).toBe(hashString('abc'));
  expect(hashString('abc')).not.toBe(hashString('abd'));
});
