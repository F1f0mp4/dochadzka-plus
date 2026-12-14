import { z } from 'zod';
import {
  createInteraction,
  DEFAULT_GEMINI_MODEL,
  InteractionHttpError,
  type InteractionReply,
} from '@/server/gemini/interactions';
import { TranscriptionError, type AudioPart, type Segment, type SpeechToText } from './types';

/** Inline audio limit of a Gemini request (the whole request must stay under 20 MB). */
export const GEMINI_MAX_BYTES = 14 * 1024 * 1024;

const outputSchema = z.object({
  segments: z.array(
    z.object({ start: z.number().nonnegative(), end: z.number().nonnegative(), text: z.string() }),
  ),
});

/** Segments as a JSON Schema for the Interactions API's response_format. */
const SEGMENTS_SCHEMA = {
  type: 'object',
  properties: {
    segments: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          start: { type: 'number' },
          end: { type: 'number' },
          text: { type: 'string' },
        },
        required: ['start', 'end', 'text'],
      },
    },
  },
  required: ['segments'],
};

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
    private readonly model = DEFAULT_GEMINI_MODEL,
  ) {}

  async transcribe(part: AudioPart, language: string): Promise<Segment[]> {
    if (part.data.byteLength > GEMINI_MAX_BYTES) {
      throw new TranscriptionError(
        `part ${part.fileName} is too large for an inline Gemini request`,
        'too_large',
      );
    }
    let reply: InteractionReply;
    try {
      reply = await createInteraction({
        apiKey: this.apiKey,
        model: this.model,
        input: [
          { type: 'text', text: PROMPT(language) },
          {
            type: 'audio',
            mime_type: part.mimeType,
            data: Buffer.from(part.data).toString('base64'),
          },
        ],
        schema: SEGMENTS_SCHEMA,
      });
    } catch (e) {
      if (e instanceof InteractionHttpError && e.status === 429) {
        throw new TranscriptionError('Gemini rate limit', 'rate_limited', e.retryAfterSec ?? 30);
      }
      throw new TranscriptionError(e instanceof Error ? e.message : String(e), 'provider');
    }
    const text = reply.text;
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
