import type { MaterialChunk } from '@dochadzka/shared/schemas';

/**
 * One recorded part of a lecture. The recorder (T3) starts a new file every few minutes, so each part
 * is a complete audio file on its own: no server-side cutting (no ffmpeg) is needed, and every part
 * stays under the providers' upload limits.
 */
export interface AudioPart {
  data: Uint8Array<ArrayBuffer>;
  mimeType: string;
  fileName: string;
  /** Seconds from the start of the recording to the start of this part. */
  offsetSec: number;
}

/** A transcribed piece of speech; times are seconds from the start of the part. */
export interface Segment {
  start: number;
  end: number;
  text: string;
}

/** Behind an interface so providers can be swapped with STT_PROVIDER (groq | gemini | mock). */
export interface SpeechToText {
  readonly name: string;
  transcribe(part: AudioPart, language: string): Promise<Segment[]>;
}

export class TranscriptionError extends Error {
  constructor(
    message: string,
    readonly code: 'not_configured' | 'too_large' | 'rate_limited' | 'provider' | 'invalid_output',
    /** For rate_limited: how long the provider asked us to wait. */
    readonly retryAfterSec?: number,
  ) {
    super(message);
  }
}

export type TranscriptChunk = MaterialChunk;
