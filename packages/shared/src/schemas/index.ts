import { z } from 'zod';
import { DIFFICULTIES, LOCALES, QUESTION_SOURCES, QUESTION_TYPES } from '../domain';

/** Quiz settings stored in quiz_sessions.settings (CLAUDE.md §4). */
export const quizSettingsSchema = z.object({
  question_count: z.int().min(1).max(30),
  seconds_per_question: z.int().min(5).max(300),
  pass_threshold: z.number().min(0).max(1),
});

/**
 * One AI-generated question — the strict output contract from CLAUDE.md §8.
 * true_false questions have exactly 2 options, single-choice exactly 4.
 */
export const generatedQuestionSchema = z
  .object({
    type: z.enum(QUESTION_TYPES),
    text: z.string().trim().min(5).max(500),
    options: z.array(z.string().trim().min(1).max(200)).min(2).max(4),
    correct_index: z.int().min(0).max(3),
    source: z.enum(QUESTION_SOURCES).exclude(['manual']),
    source_ref: z.string().trim().min(1).max(20),
    difficulty: z.enum(DIFFICULTIES),
  })
  .refine((q) => (q.type === 'true_false' ? q.options.length === 2 : q.options.length === 4), {
    message: 'single needs 4 options, true_false needs 2',
    path: ['options'],
  })
  .refine((q) => q.correct_index < q.options.length, {
    message: 'correct_index out of range',
    path: ['correct_index'],
  })
  .refine((q) => new Set(q.options.map((o) => o.toLowerCase())).size === q.options.length, {
    message: 'options must be distinct',
    path: ['options'],
  });

export const generatedQuestionsSchema = z.object({
  questions: z.array(generatedQuestionSchema).min(1),
});

export type GeneratedQuestion = z.infer<typeof generatedQuestionSchema>;

/** Landing page pilot request form (CLAUDE.md §6.4). */
export const pilotRequestSchema = z.object({
  name: z.string().trim().min(2).max(120),
  faculty: z.string().trim().min(2).max(200),
  email: z.email().max(200),
  message: z.string().trim().max(2000).optional().default(''),
});

export type PilotRequest = z.infer<typeof pilotRequestSchema>;

/** First-login onboarding on mobile (S1). */
export const onboardingSchema = z.object({
  nickname: z
    .string()
    .trim()
    .min(2)
    .max(24)
    .regex(/^[\p{L}\p{N}_.\- ]+$/u),
  isic_number: z
    .string()
    .trim()
    .regex(/^[A-Z0-9 ]{6,20}$/i)
    .optional()
    .or(z.literal('')),
  locale: z.enum(LOCALES).optional(),
});

export const universityEmailSchema = z.email();

/** Quiz settings edited on a lesson in T3 (CLAUDE.md §6.1). Stored in lessons.quiz_settings. */
export const lessonQuizSettingsSchema = quizSettingsSchema.extend({
  reminder_minutes: z.int().min(0).max(60),
  question_types: z.array(z.enum(QUESTION_TYPES)).min(1),
});

export type LessonQuizSettings = z.infer<typeof lessonQuizSettingsSchema>;

export const DEFAULT_LESSON_QUIZ_SETTINGS: LessonQuizSettings = {
  question_count: 8,
  seconds_per_question: 30,
  pass_threshold: 0.3,
  reminder_minutes: 10,
  question_types: ['single', 'true_false'],
};

/** A question as the teacher edits or adds it in T4. */
export const questionDraftSchema = z
  .object({
    type: z.enum(QUESTION_TYPES),
    text: z.string().trim().min(5).max(500),
    options: z.array(z.string().trim().min(1).max(200)).min(2).max(4),
    correct_index: z.int().min(0).max(3),
    difficulty: z.enum(DIFFICULTIES),
  })
  .refine((q) => (q.type === 'true_false' ? q.options.length === 2 : q.options.length === 4), {
    message: 'single needs 4 options, true_false needs 2',
    path: ['options'],
  })
  .refine((q) => q.correct_index < q.options.length, {
    message: 'correct_index out of range',
    path: ['correct_index'],
  })
  .refine((q) => new Set(q.options.map((o) => o.toLowerCase())).size === q.options.length, {
    message: 'options must be distinct',
    path: ['options'],
  });

export type QuestionDraft = z.infer<typeof questionDraftSchema>;

/** Text extracted from one slide/page or one transcript segment. `ref` = slide number or "mm:ss". */
export const materialChunkSchema = z.object({
  ref: z.string().min(1).max(20),
  text: z.string(),
});

export type MaterialChunk = z.infer<typeof materialChunkSchema>;

/** lesson_materials.extracted_text for kind = 'slides'. */
export const extractedSlidesSchema = z.object({
  fileName: z.string(),
  sizeBytes: z.int().nonnegative(),
  format: z.enum(['pdf', 'pptx']),
  slides: z.array(materialChunkSchema),
});

export type ExtractedSlides = z.infer<typeof extractedSlidesSchema>;
