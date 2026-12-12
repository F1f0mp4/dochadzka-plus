import { TranscriptionError, type AudioPart, type Segment, type SpeechToText } from './types';

const URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
/** Groq free tier upload limit. */
export const GROQ_MAX_BYTES = 25 * 1024 * 1024;
/** Whisper sometimes "hears" words in silence; drop segments it thinks are probably not speech. */
const NO_SPEECH_MAX = 0.8;

type VerboseJson = {
  segments?: { start: number; end: number; text: string; no_speech_prob?: number }[];
};

/** Whisper (default whisper-large-v3) on Groq's OpenAI-compatible endpoint, with segment timestamps. */
export class GroqSpeechToText implements SpeechToText {
  readonly name = 'groq';
  constructor(
    private readonly apiKey: string,
    private readonly model = 'whisper-large-v3',
  ) {}

  async transcribe(part: AudioPart, language: string): Promise<Segment[]> {
    if (part.data.byteLength > GROQ_MAX_BYTES) {
      throw new TranscriptionError(`part ${part.fileName} is larger than 25 MB`, 'too_large');
    }
    const form = new FormData();
    form.set('file', new Blob([part.data], { type: part.mimeType }), part.fileName);
    form.set('model', this.model);
    form.set('response_format', 'verbose_json');
    form.set('language', language);
    form.set('temperature', '0');

    const res = await fetch(URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.apiKey}` },
      body: form,
    });
    if (res.status === 429) {
      throw new TranscriptionError(
        'Groq rate limit',
        'rate_limited',
        Number(res.headers.get('retry-after')) || 30,
      );
    }
    if (res.status === 413) throw new TranscriptionError('Groq: file too large', 'too_large');
    if (!res.ok)
      throw new TranscriptionError(`Groq ${res.status}: ${await res.text()}`, 'provider');

    const body = (await res.json()) as VerboseJson;
    if (!Array.isArray(body.segments))
      throw new TranscriptionError('Groq: no segments in response', 'invalid_output');
    return body.segments
      .filter((s) => (s.no_speech_prob ?? 0) < NO_SPEECH_MAX)
      .map((s) => ({ start: s.start, end: s.end, text: s.text.trim() }));
  }
}
