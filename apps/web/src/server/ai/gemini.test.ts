import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GenerationInput } from './types';

vi.mock('server-only', () => ({}));
const { GeminiQuestionGenerator } = await import('./gemini');
const { getQuestionGenerator } = await import('./index');

const input: GenerationInput = {
  lessonTitle: 'Prednáška 7',
  subjectName: 'Umelá inteligencia',
  slides: [
    { ref: '3', text: 'Algoritmus A*' },
    { ref: '4', text: 'Prípustná heuristika nikdy nenadhodnotí cenu.' },
  ],
  transcript: [],
  count: 2,
  types: ['single', 'true_false'],
  avoid: [],
};

const q = (text: string, ref = '4') => ({
  type: 'single',
  text,
  options: ['Nikdy nenadhodnotí cenu', 'Je vždy presná', 'Počíta sa rýchlo', 'Ignoruje cenu'],
  correct_index: 0,
  source: 'slide',
  source_ref: ref,
  difficulty: 'easy',
});

const reply = (text: string, extra: object = {}) =>
  Response.json({
    candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }],
    usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 40, thoughtsTokenCount: 10 },
    ...extra,
  });

afterEach(() => vi.unstubAllGlobals());

describe('GeminiQuestionGenerator', () => {
  it('sends the system prompt and JSON schema, validates and counts tokens', async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string);
      expect(body.systemInstruction.parts[0].text).toContain('Slovak');
      expect(body.generationConfig.responseMimeType).toBe('application/json');
      expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('key');
      return reply(
        JSON.stringify({ questions: [q('Kedy je heuristika prípustná?'), q('Čo je A*?')] }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    const result = await new GeminiQuestionGenerator('key').generate(input);
    expect(result.questions).toHaveLength(2);
    expect(result.usage).toEqual({ model: 'gemini-2.5-flash', inputTokens: 100, outputTokens: 50 });
    expect(fetchMock.mock.calls[0]![0]).toContain('models/gemini-2.5-flash:generateContent');
  });

  it('retries once after invalid JSON and drops questions citing slides that do not exist', async () => {
    const replies = [
      reply('{ not json'),
      reply(JSON.stringify({ questions: [q('Dobrá otázka?'), q('Zlý zdroj?', '99')] })),
    ];
    vi.stubGlobal('fetch', async () => replies.shift());
    const result = await new GeminiQuestionGenerator('key').generate(input);
    expect(result.questions.map((x) => x.text)).toEqual(['Dobrá otázka?']);
  });

  it('maps a blocked prompt, a bad key and a server error', async () => {
    vi.stubGlobal('fetch', async () => reply('', { promptFeedback: { blockReason: 'SAFETY' } }));
    await expect(new GeminiQuestionGenerator('key').generate(input)).rejects.toMatchObject({
      code: 'refused',
    });
    vi.stubGlobal('fetch', async () => new Response('API key not valid', { status: 400 }));
    await expect(new GeminiQuestionGenerator('key').generate(input)).rejects.toMatchObject({
      code: 'not_configured',
    });
    vi.stubGlobal('fetch', async () => new Response('busy', { status: 503 }));
    await expect(new GeminiQuestionGenerator('key').generate(input)).rejects.toMatchObject({
      code: 'provider',
    });
  });
});

describe('getQuestionGenerator', () => {
  it('defaults to Gemini and needs its key', () => {
    expect(getQuestionGenerator({ GEMINI_API_KEY: 'k' })).toBeInstanceOf(GeminiQuestionGenerator);
    expect(() => getQuestionGenerator({})).toThrow('GEMINI_API_KEY');
    expect(getQuestionGenerator({ AI_PROVIDER: 'mock' }).constructor.name).toBe(
      'MockQuestionGenerator',
    );
    expect(
      getQuestionGenerator({ AI_PROVIDER: 'claude', ANTHROPIC_API_KEY: 'x' }).constructor.name,
    ).toBe('ClaudeQuestionGenerator');
  });
});
