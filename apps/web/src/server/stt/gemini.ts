import { z } from 'zod';
import { TranscriptionError, type AudioPart, type Segment, type SpeechToText } from './types';

/** Inline audio limit of a Gemini request (the whole request must stay under 20 MB). */
export const GEMINI_MAX_BYTES = 14 * 1024 * 1024;

const outputSchema = z.object({
  segments: z.array(
    z.object({ start: z.number().nonnegative(), end: z.number().nonnegative(), text: z.string() }),
  ),
});

const PROMPT = (language: string) =>
  `Transcribe this lecture recording word for word in its original language (${language}). ` +
  'Do not translate, summarize or correct the speaker. Split it into segments of one or two sentences. ' +
  'For each segment give start and end in seconds from the beginning of the audio. ' +
  'Leave out silence, noise and music.';

/**
 * Gemini audio understanding, for comparing Slovak quality with Whisper. Note: on the free (unpaid)
 * quota Google may use submitted content to improve its products, so use a paid key for real lectures.
 */
export class GeminiSpeechToText implements SpeechToText {
  readonly name = 'gemini';
  constructor(
    private readonly apiKey: string,
    private readonly model = 'gemini-2.5-flash',
  ) {}

  async transcribe(part: AudioPart, language: string): Promise<Segment[]> {
    if (part.data.byteLength > GEMINI_MAX_BYTES) {
      throw new TranscriptionError(
        `part ${part.fileName} is too large for an inline Gemini request`,
        'too_large',
      );
    }
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: PROMPT(language) },
              {
                inline_data: {
                  mime_type: part.mimeType,
                  data: Buffer.from(part.data).toString('base64'),
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: {
              segments: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  properties: {
                    start: { type: 'NUMBER' },
                    end: { type: 'NUMBER' },
                    text: { type: 'STRING' },
                  },
                  required: ['start', 'end', 'text'],
                },
              },
            },
            required: ['segments'],
          },
        },
      }),
    });
    if (res.status === 429) {
      throw new TranscriptionError(
        'Gemini rate limit',
        'rate_limited',
        Number(res.headers.get('retry-after')) || 30,
      );
    }
    if (!res.ok)
      throw new TranscriptionError(`Gemini ${res.status}: ${await res.text()}`, 'provider');

    const body = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new TranscriptionError('Gemini returned invalid JSON', 'invalid_output');
    }
    const result = outputSchema.safeParse(parsed);
    if (!result.success)
      throw new TranscriptionError('Gemini output does not match the schema', 'invalid_output');
    return result.data.segments.map((s) => ({ ...s, text: s.text.trim() }));
  }
}
