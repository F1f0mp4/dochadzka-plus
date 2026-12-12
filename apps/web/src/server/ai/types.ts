import type {
  GeneratedQuestion,
  LessonQuizSettings,
  MaterialChunk,
} from '@dochadzka/shared/schemas';

export interface GenerationInput {
  lessonTitle: string;
  subjectName: string;
  slides: MaterialChunk[];
  /** Phase 5: transcript segments, ref = "mm:ss". */
  transcript: MaterialChunk[];
  count: number;
  types: LessonQuizSettings['question_types'];
  /** Question texts that must not be repeated (used when regenerating one question). */
  avoid: string[];
}

export interface GenerationResult {
  questions: GeneratedQuestion[];
  usage: { model: string; inputTokens: number; outputTokens: number };
}

/** Behind an interface so the Claude provider can be swapped for the offline mock (AI_PROVIDER=mock). */
export interface QuestionGenerator {
  generate(input: GenerationInput): Promise<GenerationResult>;
}

export class GenerationError extends Error {
  constructor(
    message: string,
    readonly code:
      'no_material' | 'too_large' | 'invalid_output' | 'refused' | 'provider' | 'not_configured',
  ) {
    super(message);
  }
}
