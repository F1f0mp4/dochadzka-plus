import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const {
  formatTimestamp,
  getSpeechToText,
  transcribeRecording,
  TranscriptionError,
  GroqSpeechToText,
  GeminiSpeechToText,
} = await import('./index').then(async (m) => ({
  ...m,
  ...(await import('./groq')),
  ...(await import('./gemini')),
}));

const part = (offsetSec: number, name = 'p.webm') => ({
  data: new Uint8Array([1, 2, 3]),
  mimeType: 'audio/webm',
  fileName: name,
  offsetSec,
});

afterEach(() => vi.unstubAllGlobals());

describe('formatTimestamp', () => {
  it('formats minutes and seconds, past one hour too', () => {
    expect(formatTimestamp(0)).toBe('0:00');
    expect(formatTimestamp(2050.7)).toBe('34:10');
    expect(formatTimestamp(4502)).toBe('75:02');
  });
});

describe('getSpeechToText', () => {
  it('defaults to Groq and requires its key', () => {
    expect(getSpeechToText({ GROQ_API_KEY: 'k' }).name).toBe('groq');
    expect(() => getSpeechToText({})).toThrow(TranscriptionError);
    expect(getSpeechToText({ STT_PROVIDER: 'gemini', GEMINI_API_KEY: 'k' }).name).toBe('gemini');
    expect(getSpeechToText({ STT_PROVIDER: 'mock' }).name).toBe('mock');
  });
});

describe('transcribeRecording', () => {
  it('orders parts, offsets timestamps and skips empty text', async () => {
    const stt = {
      name: 'fake',
      transcribe: vi.fn(async (p: { fileName: string }) =>
        p.fileName === 'b'
          ? [{ start: 10, end: 12, text: 'Druhá časť' }]
          : [
              { start: 0, end: 3, text: 'Dobrý deň' },
              { start: 3, end: 4, text: '' },
            ],
      ),
    };
    const chunks = await transcribeRecording(stt, [part(600, 'b'), part(0, 'a')]);
    expect(chunks).toEqual([
      { ref: '0:00', text: 'Dobrý deň' },
      { ref: '10:10', text: 'Druhá časť' },
    ]);
  });

  it('waits and retries when rate limited, then gives up', async () => {
    const sleep = vi.fn(async () => undefined);
    let calls = 0;
    const flaky = {
      name: 'flaky',
      transcribe: async () => {
        if (calls++ === 0) throw new TranscriptionError('rl', 'rate_limited', 7);
        return [{ start: 1, end: 2, text: 'ok' }];
      },
    };
    expect(await transcribeRecording(flaky, [part(0)], { sleep })).toEqual([
      { ref: '0:01', text: 'ok' },
    ]);
    expect(sleep).toHaveBeenCalledWith(7000);

    const always = {
      name: 'x',
      transcribe: async () => Promise.reject(new TranscriptionError('rl', 'rate_limited', 1)),
    };
    await expect(transcribeRecording(always, [part(0)], { sleep, maxRetries: 2 })).rejects.toThrow(
      'rl',
    );
  });
});

describe('GroqSpeechToText', () => {
  it('sends Slovak verbose_json and drops likely non-speech', async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const form = init.body as FormData;
      expect(form.get('response_format')).toBe('verbose_json');
      expect(form.get('language')).toBe('sk');
      expect(form.get('model')).toBe('whisper-large-v3');
      return Response.json({
        segments: [
          { start: 0, end: 2, text: ' Heuristika ', no_speech_prob: 0.01 },
          { start: 2, end: 30, text: 'Ďakujem.', no_speech_prob: 0.95 },
        ],
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    expect(await new GroqSpeechToText('k').transcribe(part(0), 'sk')).toEqual([
      { start: 0, end: 2, text: 'Heuristika' },
    ]);
  });

  it('maps 429 to rate_limited with retry-after', async () => {
    vi.stubGlobal(
      'fetch',
      async () => new Response('slow down', { status: 429, headers: { 'retry-after': '12' } }),
    );
    await expect(new GroqSpeechToText('k').transcribe(part(0), 'sk')).rejects.toMatchObject({
      code: 'rate_limited',
      retryAfterSec: 12,
    });
  });
});

describe('GeminiSpeechToText', () => {
  it('parses the JSON segments and rejects malformed output', async () => {
    const reply = (text: string) =>
      Response.json({
        status: 'completed',
        steps: [{ type: 'model_output', content: [{ type: 'text', text }] }],
      });
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string);
      expect(body.input[1]).toMatchObject({ type: 'audio', mime_type: 'audio/webm' });
      return reply(JSON.stringify({ segments: [{ start: 1.5, end: 3, text: ' A* ' }] }));
    });
    expect(await new GeminiSpeechToText('k').transcribe(part(0), 'sk')).toEqual([
      { start: 1.5, end: 3, text: 'A*' },
    ]);
    vi.stubGlobal('fetch', async () => reply('not json'));
    await expect(new GeminiSpeechToText('k').transcribe(part(0), 'sk')).rejects.toMatchObject({
      code: 'invalid_output',
    });
    vi.stubGlobal('fetch', async () => new Response('slow down', { status: 429 }));
    await expect(new GeminiSpeechToText('k').transcribe(part(0), 'sk')).rejects.toMatchObject({
      code: 'rate_limited',
    });
  });
});
