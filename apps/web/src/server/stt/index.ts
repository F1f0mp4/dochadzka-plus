import 'server-only';
import { GeminiSpeechToText } from './gemini';
import { GroqSpeechToText } from './groq';
import { MockSpeechToText } from './mock';
import {
  TranscriptionError,
  type AudioPart,
  type Segment,
  type SpeechToText,
  type TranscriptChunk,
} from './types';

export * from './types';

/**
 * STT_PROVIDER=groq (default) → Whisper on Groq (GROQ_API_KEY, model STT_GROQ_MODEL);
 * gemini → Gemini audio (GEMINI_API_KEY, model STT_GEMINI_MODEL); mock → offline placeholder.
 */
export function getSpeechToText(
  env: Record<string, string | undefined> = process.env,
): SpeechToText {
  const provider = env.STT_PROVIDER || 'groq';
  if (provider === 'mock') return new MockSpeechToText();
  if (provider === 'gemini') {
    if (!env.GEMINI_API_KEY)
      throw new TranscriptionError('GEMINI_API_KEY is not set', 'not_configured');
    return new GeminiSpeechToText(env.GEMINI_API_KEY, env.STT_GEMINI_MODEL || undefined);
  }
  if (provider === 'groq') {
    if (!env.GROQ_API_KEY)
      throw new TranscriptionError('GROQ_API_KEY is not set', 'not_configured');
    return new GroqSpeechToText(env.GROQ_API_KEY, env.STT_GROQ_MODEL || undefined);
  }
  throw new TranscriptionError(`unknown STT_PROVIDER "${provider}"`, 'not_configured');
}

/** "34:10" — minutes may go past 59 for long lectures ("75:02"). */
export function formatTimestamp(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

type Options = { language?: string; maxRetries?: number; sleep?: (ms: number) => Promise<void> };

/**
 * Transcribes the parts one after another (free tiers limit requests per minute), waits and retries
 * when rate limited, and returns transcript chunks with timestamps from the start of the recording,
 * ready to be stored and passed to question generation (ref = "mm:ss").
 */
export async function transcribeRecording(
  stt: SpeechToText,
  parts: AudioPart[],
  {
    language = 'sk',
    maxRetries = 3,
    sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  }: Options = {},
): Promise<TranscriptChunk[]> {
  const chunks: TranscriptChunk[] = [];
  for (const part of [...parts].sort((a, b) => a.offsetSec - b.offsetSec)) {
    let segments: Segment[] | undefined;
    for (let attempt = 0; !segments; attempt++) {
      try {
        segments = await stt.transcribe(part, language);
      } catch (e) {
        if (e instanceof TranscriptionError && e.code === 'rate_limited' && attempt < maxRetries) {
          await sleep((e.retryAfterSec ?? 30) * 1000);
          continue;
        }
        throw e;
      }
    }
    for (const s of segments) {
      if (s.text) chunks.push({ ref: formatTimestamp(part.offsetSec + s.start), text: s.text });
    }
  }
  return chunks;
}
