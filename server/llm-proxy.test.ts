import { describe, expect, it } from 'vitest';
import {
  LLM_GENERATE_PATH,
  buildUserPrompt,
  handleLlmProxyRequest,
  normalizeModelResponse,
  parseGenerationRequest,
  parseModelJson,
  readChatCompletionContent,
  readChatCompletionFinishReason,
  isGemini3Model,
  redactSensitiveText,
  repairJsonText,
  resolveLlmConfig,
  resolveLlmMaxTokens,
  resolveLlmReasoningEffort,
  resolveLlmTimeoutMs,
  type LlmEnv,
  type LlmLogger,
} from './llm-proxy';

const FEN = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1';

const validBody = {
  locale: 'en',
  count: 1,
  moveCount: 1,
  themes: ['missed_mate'],
  profile: {
    analyzedGames: 3,
    totalGames: 5,
    averageAccuracy: 82.5,
    blunderRate: 7.2,
    themes: [
      { theme: 'missed_mate', mistakes: 2, weightedLoss: 90, averageLoss: 45 },
      { theme: 'unknown', mistakes: 1, weightedLoss: 1, averageLoss: 1 },
    ],
    phases: [{ phase: 'middlegame', moves: 30, blunders: 2, blunderRate: 6.7 }],
    openings: [{ name: 'Italian Game', games: 3, accuracy: 80.1 }],
  },
};

const modelPayload = {
  lesson: {
    title: 'Finish the attack',
    summary: 'You miss forced mates.',
    concept: 'Check every check first.',
    tips: ['Scan checks.', 'Verify escapes.'],
    theme: 'missed_mate',
  },
  puzzles: [
    {
      theme: 'missed_mate',
      fen: FEN,
      moveCount: 1,
      solution: ['a1a8'],
      title: 'Back rank mate',
      explanation: 'The back rank is weak.',
      difficulty: 'easy',
    },
  ],
};

function completion(content: string, status = 200): Response {
  return new Response(
    JSON.stringify({
      choices: [{ message: { role: 'assistant', content } }],
    }),
    { status, headers: { 'Content-Type': 'application/json' } },
  );
}

function requestWith(
  body: unknown = validBody,
  options: { method?: string; path?: string; headers?: Record<string, string> } = {},
): Request {
  return new Request(`http://localhost${options.path ?? LLM_GENERATE_PATH}`, {
    method: options.method ?? 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
    body: options.method === 'GET' ? undefined : JSON.stringify(body),
  });
}

const env: LlmEnv = { LLM_API_KEY: 'test-key', LLM_MODEL: 'test-model' };

describe('resolveLlmConfig', () => {
  it('reads LLM_* and OPENAI_* fallbacks', () => {
    expect(resolveLlmConfig({})).toBeNull();
    expect(resolveLlmConfig({ OPENAI_API_KEY: 'sk-test' })).toEqual({
      apiKey: 'sk-test',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
    });
    expect(
      resolveLlmConfig({
        LLM_API_KEY: 'key',
        LLM_BASE_URL: 'https://example.test/v1/',
        LLM_MODEL: 'custom',
      }),
    ).toEqual({ apiKey: 'key', baseUrl: 'https://example.test/v1', model: 'custom' });
    expect(
      resolveLlmConfig({ LLM_API_KEY: 'key', LLM_BASE_URL: 'http://localhost:11434/v1' }),
    ).not.toBeNull();
  });

  it('defaults to Gemini when only GEMINI_API_KEY is provided', () => {
    expect(resolveLlmConfig({ GEMINI_API_KEY: 'gemini-key' })).toEqual({
      apiKey: 'gemini-key',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
      model: 'gemini-2.5-flash',
    });
    expect(
      resolveLlmConfig({
        GEMINI_API_KEY: 'gemini-key',
        LLM_MODEL: 'gemini-2.5-pro',
      }),
    ).toMatchObject({ model: 'gemini-2.5-pro' });
    // An explicit generic key keeps the OpenAI defaults even if Gemini is also set.
    expect(
      resolveLlmConfig({ LLM_API_KEY: 'generic', GEMINI_API_KEY: 'gemini-key' }),
    ).toMatchObject({ apiKey: 'generic', baseUrl: 'https://api.openai.com/v1' });
  });

  it('rejects unsafe or credentialed base URLs', () => {
    expect(
      resolveLlmConfig({ LLM_API_KEY: 'key', LLM_BASE_URL: 'http://example.com/v1' }),
    ).toBeNull();
    expect(
      resolveLlmConfig({ LLM_API_KEY: 'key', LLM_BASE_URL: 'https://u:p@example.com/v1' }),
    ).toBeNull();
    expect(resolveLlmConfig({ LLM_API_KEY: 'key', LLM_BASE_URL: 'not a url' })).toBeNull();
  });
});

describe('parseGenerationRequest', () => {
  it('normalizes valid payloads and strips unknown values', () => {
    const parsed = parseGenerationRequest(validBody);
    expect(parsed).not.toBeNull();
    expect(parsed?.themes).toEqual(['missed_mate']);
    expect(parsed?.moveCounts).toEqual([1]);
    expect(parsed?.profile.themes).toHaveLength(1);
    expect(parsed?.profile.phases[0]?.phase).toBe('middlegame');

    const perPuzzle = parseGenerationRequest({
      ...validBody,
      count: 3,
      moveCount: undefined,
      moveCounts: [1, 3, 5],
    });
    expect(perPuzzle?.moveCounts).toEqual([1, 3, 5]);
    expect(parsed?.locales).toEqual(['en']);

    const multilingual = parseGenerationRequest({
      ...validBody,
      locale: 'fr',
      locales: ['en', 'fr'],
    });
    expect(multilingual?.locales).toEqual(['en', 'fr']);
    expect(
      parseGenerationRequest({ ...validBody, locale: 'fr', locales: ['en'] })?.locales,
    ).toEqual(['fr', 'en']);
  });

  it.each([
    null,
    { ...validBody, locale: 'de' },
    { ...validBody, locales: [] },
    { ...validBody, locales: ['en', 'de'] },
    { ...validBody, count: 0 },
    { ...validBody, count: 11 },
    { ...validBody, moveCount: 0 },
    { ...validBody, moveCount: 6 },
    { ...validBody, moveCount: undefined },
    { ...validBody, moveCounts: [1, 2] },
    { ...validBody, moveCount: undefined, count: 2, moveCounts: [1, 6] },
    { ...validBody, themes: [] },
    { ...validBody, themes: ['nope'] },
    { ...validBody, profile: null },
  ])('rejects invalid payload %j', (value) => {
    expect(parseGenerationRequest(value)).toBeNull();
  });
});

describe('prompt and model output helpers', () => {
  it('builds a prompt with language, per-puzzle move counts and profile', () => {
    const request = parseGenerationRequest({
      ...validBody,
      locale: 'fr',
      locales: ['en', 'fr'],
      count: 2,
      moveCount: undefined,
      moveCounts: [2, 5],
    });
    if (!request) throw new Error('expected valid request');
    const prompt = buildUserPrompt(request);
    expect(prompt).toContain('French (fr)');
    expect(prompt).toContain('English (en)');
    expect(prompt).toContain('moveCount 2 (3-ply solution)');
    expect(prompt).toContain('moveCount 5 (9-ply solution)');
    expect(prompt).toContain('missed_mate');
    expect(prompt).toContain('trouver le mat forcé');
  });

  it('parses plain, fenced and wrapped JSON', () => {
    expect(parseModelJson('{"a":1}')).toEqual({ a: 1 });
    expect(parseModelJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseModelJson('Here you go {"a":1} thanks')).toEqual({ a: 1 });
    expect(parseModelJson('not json')).toBeNull();
    expect(parseModelJson('')).toBeNull();
    expect(parseModelJson('{"broken":')).toBeNull();
  });

  it('repairs raw control characters and trailing commas from model JSON', () => {
    const raw = '{"lesson":{"title":"Line one\nline two",}, "puzzles":[{"fen":"x",},],}';
    expect(repairJsonText(raw)).toContain('Line one\\nline two');
    expect(parseModelJson(raw)).toEqual({
      lesson: { title: 'Line one\nline two' },
      puzzles: [{ fen: 'x' }],
    });
  });

  it('resolves the optional max-token budget with safe bounds', () => {
    expect(resolveLlmMaxTokens({})).toBe(16384);
    expect(resolveLlmMaxTokens({ LLM_MAX_TOKENS: 'abc' })).toBe(16384);
    expect(resolveLlmMaxTokens({ LLM_MAX_TOKENS: '200' })).toBe(1024);
    expect(resolveLlmMaxTokens({ LLM_MAX_TOKENS: '999999' })).toBe(32768);
    expect(resolveLlmMaxTokens({ LLM_MAX_TOKENS: '12000' })).toBe(12000);
  });

  it('resolves the optional timeout with safe bounds', () => {
    expect(resolveLlmTimeoutMs({})).toBe(180000);
    expect(resolveLlmTimeoutMs({ LLM_TIMEOUT_MS: 'abc' })).toBe(180000);
    expect(resolveLlmTimeoutMs({ LLM_TIMEOUT_MS: '1' })).toBe(10000);
    expect(resolveLlmTimeoutMs({ LLM_TIMEOUT_MS: '9999999' })).toBe(600000);
    expect(resolveLlmTimeoutMs({ LLM_TIMEOUT_MS: '240000' })).toBe(240000);
  });

  it('defaults Gemini 3 models to low reasoning effort and honors overrides', () => {
    expect(isGemini3Model('gemini-3.8-flash')).toBe(true);
    expect(isGemini3Model('google/gemini-3.5-flash')).toBe(true);
    expect(isGemini3Model('gemini-3-flash')).toBe(true);
    expect(isGemini3Model('gemini-2.5-flash')).toBe(false);
    expect(isGemini3Model('gpt-4o-mini')).toBe(false);

    expect(resolveLlmReasoningEffort({}, 'gemini-3.8-flash')).toBe('low');
    expect(resolveLlmReasoningEffort({ LLM_REASONING_EFFORT: 'HIGH' }, 'gemini-3.8-flash')).toBe(
      'high',
    );
    expect(resolveLlmReasoningEffort({}, 'gpt-4o-mini')).toBeNull();
    expect(resolveLlmReasoningEffort({ LLM_REASONING_EFFORT: 'medium' }, 'gpt-4o-mini')).toBe(
      'medium',
    );
    expect(resolveLlmReasoningEffort({ LLM_REASONING_EFFORT: 'minimal' }, 'gemini-3.8-flash')).toBe(
      'low',
    );
  });

  it('reads finish reasons from chat completions', () => {
    expect(readChatCompletionFinishReason({ choices: [{ finish_reason: 'length' }] })).toBe(
      'length',
    );
    expect(readChatCompletionFinishReason({ choices: [{}] })).toBeNull();
    expect(readChatCompletionFinishReason(null)).toBeNull();
  });

  it('reads string and array chat completion content', () => {
    expect(readChatCompletionContent({ choices: [{ message: { content: 'hi' } }] })).toBe('hi');
    expect(
      readChatCompletionContent({
        choices: [{ message: { content: [{ type: 'text', text: 'a' }, { text: 'b' }] } }],
      }),
    ).toBe('ab');
    expect(readChatCompletionContent({ choices: [] })).toBeNull();
    expect(readChatCompletionContent(null)).toBeNull();
  });

  it('normalizes responses, caps counts and fills a fallback lesson', () => {
    const request = parseGenerationRequest({ ...validBody, count: 2 });
    if (!request) throw new Error('expected valid request');
    const second = {
      ...modelPayload.puzzles[0],
      title: 'Second',
      solution: ['a1a8'],
    };
    const normalized = normalizeModelResponse(
      {
        puzzles: [
          modelPayload.puzzles[0],
          second,
          { ...modelPayload.puzzles[0], moveCount: 5 },
          { ...modelPayload.puzzles[0], solution: [] },
          { ...modelPayload.puzzles[0], title: '' },
          modelPayload.puzzles[0],
        ],
        lesson: { title: 'No tips' },
      },
      request,
    );
    expect(normalized?.puzzles).toHaveLength(2);
    expect(normalized?.lesson.title).toBe('Training plan');
    expect(normalized?.puzzles[0]?.difficulty).toBe('easy');

    expect(normalizeModelResponse({ puzzles: [] }, request)).toBeNull();
    expect(normalizeModelResponse(null, request)).toBeNull();
  });

  it('normalizes localized translations for every requested locale', () => {
    const request = parseGenerationRequest({
      ...validBody,
      locale: 'fr',
      locales: ['en', 'fr'],
    });
    if (!request) throw new Error('expected valid request');
    const localized = {
      lesson: {
        theme: 'missed_mate',
        translations: {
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
        },
      },
      puzzles: [
        {
          theme: 'missed_mate',
          fen: FEN,
          moveCount: 1,
          solution: ['a1a8'],
          difficulty: 'easy',
          translations: {
            en: { title: 'Back rank mate', explanation: 'The back rank is weak.' },
            fr: { title: 'Mat du couloir', explanation: 'La rangée du fond est faible.' },
          },
        },
      ],
    };
    const normalized = normalizeModelResponse(localized, request);
    expect(normalized?.lesson).toMatchObject({
      title: 'Terminer l’attaque',
      theme: 'missed_mate',
    });
    expect(normalized?.lesson.translations.en?.title).toBe('Finish the attack');
    expect(normalized?.lesson.translations.fr?.tips).toHaveLength(2);
    expect(normalized?.puzzles[0]).toMatchObject({
      title: 'Mat du couloir',
      explanation: 'La rangée du fond est faible.',
    });
    expect(normalized?.puzzles[0]?.translations.en).toEqual({
      title: 'Back rank mate',
      explanation: 'The back rank is weak.',
    });

    const frFallback = normalizeModelResponse(
      { puzzles: [{ ...localized.puzzles[0], translations: undefined }], lesson: {} },
      request,
    );
    expect(frFallback).toBeNull();

    const fallbackLesson = normalizeModelResponse(
      { puzzles: [{ ...modelPayload.puzzles[0], translations: undefined }], lesson: {} },
      { ...request, locale: 'fr', locales: ['en', 'fr'] },
    );
    expect(fallbackLesson?.lesson.title).toBe('Plan d’entraînement');
    expect(fallbackLesson?.lesson.summary).toContain('trouver le mat forcé');
    expect(fallbackLesson?.lesson.translations.en?.summary).toContain('find the forced mate');
  });
});

describe('handleLlmProxyRequest', () => {
  it('rejects unsupported methods, paths, origins and content types', async () => {
    const fetchImpl = (async () => completion('{}')) as unknown as typeof fetch;
    expect(
      (await handleLlmProxyRequest(requestWith(validBody, { method: 'GET' }), fetchImpl, env))
        .status,
    ).toBe(405);
    expect(
      (
        await handleLlmProxyRequest(
          requestWith(validBody, { path: '/api/llm/other' }),
          fetchImpl,
          env,
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await handleLlmProxyRequest(
          requestWith(validBody, { headers: { 'Sec-Fetch-Site': 'cross-site' } }),
          fetchImpl,
          env,
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await handleLlmProxyRequest(
          new Request(`http://localhost${LLM_GENERATE_PATH}`, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: '{}',
          }),
          fetchImpl,
          env,
        )
      ).status,
    ).toBe(415);
  });

  it('returns 400 for malformed JSON and 413 for oversized bodies', async () => {
    const fetchImpl = (async () => completion('{}')) as unknown as typeof fetch;
    const malformed = new Request(`http://localhost${LLM_GENERATE_PATH}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{broken',
    });
    expect((await handleLlmProxyRequest(malformed, fetchImpl, env)).status).toBe(400);

    const huge = new Request(`http://localhost${LLM_GENERATE_PATH}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...validBody, padding: 'x'.repeat(70 * 1024) }),
    });
    expect((await handleLlmProxyRequest(huge, fetchImpl, env)).status).toBe(413);
  });

  it('returns 400 for invalid request bodies', async () => {
    const fetchImpl = (async () => completion('{}')) as unknown as typeof fetch;
    const response = await handleLlmProxyRequest(
      requestWith({ ...validBody, count: 99 }),
      fetchImpl,
      env,
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'invalid_request' });
  });

  it('returns 503 when no API key is configured', async () => {
    const fetchImpl = (async () => completion('{}')) as unknown as typeof fetch;
    const response = await handleLlmProxyRequest(requestWith(), fetchImpl, {});
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'llm_not_configured' });
  });

  it('calls the chat completions endpoint and returns normalized puzzles', async () => {
    let capturedUrl = '';
    let capturedInit: RequestInit | undefined;
    const fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedInit = init;
      return completion(`\`\`\`json\n${JSON.stringify(modelPayload)}\n\`\`\``);
    }) as unknown as typeof fetch;

    const response = await handleLlmProxyRequest(requestWith(), fetchImpl, env);
    expect(response.status).toBe(200);
    expect(capturedUrl).toBe('https://api.openai.com/v1/chat/completions');
    expect(capturedInit?.method).toBe('POST');
    expect((capturedInit?.headers as Record<string, string>).Authorization).toBe('Bearer test-key');
    const sent = JSON.parse(String(capturedInit?.body)) as {
      model: string;
      response_format?: { type: string };
      reasoning_effort?: string;
      messages: Array<{ content: string }>;
    };
    expect(sent.model).toBe('test-model');
    expect(sent.response_format).toEqual({ type: 'json_object' });
    expect(sent.reasoning_effort).toBeUndefined();
    expect(sent.messages[0]?.content).toContain('chess coach');
    expect(sent.messages[1]?.content).toContain('missed_mate');

    const body = (await response.json()) as typeof modelPayload;
    expect(body.puzzles).toHaveLength(1);
    expect(body.puzzles[0]?.solution).toEqual(['a1a8']);
    expect(body.lesson.title).toBe('Finish the attack');
  });

  it('sends low reasoning_effort for Gemini 3 models unless overridden', async () => {
    let capturedBody = '';
    const fetchImpl = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      capturedBody = String(init?.body);
      return completion(JSON.stringify(modelPayload));
    }) as unknown as typeof fetch;
    const geminiEnv: LlmEnv = {
      GEMINI_API_KEY: 'gemini-key',
      LLM_MODEL: 'gemini-3.8-flash',
    };
    const response = await handleLlmProxyRequest(requestWith(), fetchImpl, geminiEnv);
    expect(response.status).toBe(200);
    expect(JSON.parse(capturedBody)).toMatchObject({
      model: 'gemini-3.8-flash',
      reasoning_effort: 'low',
    });

    const override = await handleLlmProxyRequest(requestWith(), fetchImpl, {
      ...geminiEnv,
      LLM_REASONING_EFFORT: 'medium',
    });
    expect(override.status).toBe(200);
    expect(JSON.parse(capturedBody)).toMatchObject({ reasoning_effort: 'medium' });
  });

  it('retries without response_format when the provider rejects it', async () => {
    let calls = 0;
    const fetchImpl = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      calls += 1;
      const sent = JSON.parse(String(init?.body)) as { response_format?: unknown };
      if (sent.response_format) return new Response('bad', { status: 400 });
      return completion(JSON.stringify(modelPayload));
    }) as unknown as typeof fetch;

    const response = await handleLlmProxyRequest(requestWith(), fetchImpl, env);
    expect(response.status).toBe(200);
    expect(calls).toBe(2);
  });

  it('maps rate limits, upstream failures, invalid responses and timeouts', async () => {
    const rateLimited = await handleLlmProxyRequest(
      requestWith(),
      (async () =>
        new Response('{}', {
          status: 429,
          headers: { 'Retry-After': '12' },
        })) as unknown as typeof fetch,
      env,
    );
    expect(rateLimited.status).toBe(429);
    expect(rateLimited.headers.get('retry-after')).toBe('12');
    expect(await rateLimited.json()).toEqual({ error: 'llm_rate_limited' });

    const upstream = await handleLlmProxyRequest(
      requestWith(),
      (async () => new Response('{}', { status: 500 })) as unknown as typeof fetch,
      env,
    );
    expect(upstream.status).toBe(502);
    expect(await upstream.json()).toMatchObject({ error: 'llm_upstream_error' });

    const badJson = await handleLlmProxyRequest(
      requestWith(),
      (async () => completion('not json')) as unknown as typeof fetch,
      env,
    );
    expect(badJson.status).toBe(502);
    expect(await badJson.json()).toEqual({ error: 'llm_invalid_response' });

    const emptyPuzzles = await handleLlmProxyRequest(
      requestWith(),
      (async () =>
        completion(
          JSON.stringify({ lesson: modelPayload.lesson, puzzles: [] }),
        )) as unknown as typeof fetch,
      env,
    );
    expect(emptyPuzzles.status).toBe(502);

    const timeout = await handleLlmProxyRequest(
      requestWith(),
      (async () => {
        const error = new Error('aborted');
        error.name = 'AbortError';
        throw error;
      }) as unknown as typeof fetch,
      env,
    );
    expect(timeout.status).toBe(504);
    expect(await timeout.json()).toEqual({ error: 'llm_timeout' });

    const network = await handleLlmProxyRequest(
      requestWith(),
      (async () => {
        throw new Error('offline');
      }) as unknown as typeof fetch,
      env,
    );
    expect(network.status).toBe(502);
  });

  it('logs safe diagnostics for errors and configuration without leaking secrets', async () => {
    const entries: Array<{ level: string; message: string; details?: Record<string, unknown> }> =
      [];
    const logger: LlmLogger = {
      info: (message, details) => entries.push({ level: 'info', message, details }),
      warn: (message, details) => entries.push({ level: 'warn', message, details }),
      error: (message, details) => entries.push({ level: 'error', message, details }),
    };

    const missingConfig = await handleLlmProxyRequest(
      requestWith(),
      (async () => completion('{}')) as unknown as typeof fetch,
      {},
      1000,
      logger,
    );
    expect(missingConfig.status).toBe(503);
    expect(entries).toContainEqual(
      expect.objectContaining({
        level: 'error',
        message: expect.stringContaining('LLM not configured'),
      }),
    );

    entries.length = 0;
    const upstream = await handleLlmProxyRequest(
      requestWith(),
      (async () =>
        new Response(
          JSON.stringify({
            error: {
              message: 'models/gemini-3.8-flash is not found (key AIza-secret-key-1234567890)',
            },
          }),
          { status: 404 },
        )) as unknown as typeof fetch,
      env,
      1000,
      logger,
    );
    expect(upstream.status).toBe(502);
    const errorLog = entries.find((entry) => entry.level === 'error');
    expect(errorLog).toMatchObject({
      message: 'LLM provider returned an error',
      details: { status: 404, model: 'test-model' },
    });
    expect(String(errorLog?.details?.detail)).toContain('gemini-3.8-flash is not found');
    const serialized = JSON.stringify(entries);
    expect(serialized).not.toContain('test-key');
    expect(serialized).not.toContain('AIza-secret-key');

    expect(redactSensitiveText('Bearer abcdef key=secret-AIza123456789012345')).not.toContain(
      'secret-AIza',
    );
  });

  it('reports truncated model replies with the finish reason and tail', async () => {
    const entries: Array<{ level: string; message: string; details?: Record<string, unknown> }> =
      [];
    const logger: LlmLogger = {
      info: (message, details) => entries.push({ level: 'info', message, details }),
      warn: (message, details) => entries.push({ level: 'warn', message, details }),
      error: (message, details) => entries.push({ level: 'error', message, details }),
    };
    const truncated = '{"lesson":{"title":"Long"';
    const response = await handleLlmProxyRequest(
      requestWith(),
      (async () =>
        new Response(
          JSON.stringify({
            choices: [{ finish_reason: 'length', message: { content: truncated } }],
          }),
          { status: 200 },
        )) as unknown as typeof fetch,
      env,
      1000,
      logger,
    );
    expect(response.status).toBe(502);
    expect(entries).toContainEqual(
      expect.objectContaining({
        level: 'error',
        message: expect.stringContaining('truncated (finish_reason=length)'),
        details: expect.objectContaining({
          finishReason: 'length',
          contentLength: truncated.length,
        }),
      }),
    );
  });
});
