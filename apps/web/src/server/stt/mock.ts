import type { AudioPart, Segment, SpeechToText } from './types';

/** Offline provider for development and tests: one placeholder segment per part. */
export class MockSpeechToText implements SpeechToText {
  readonly name = 'mock';
  async transcribe(part: AudioPart): Promise<Segment[]> {
    return [{ start: 0, end: 5, text: `[Testovací prepis: ${part.fileName}]` }];
  }
}
