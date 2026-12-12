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

// ─── Live quiz RPC payloads (supabase/migrations/20261212020000_live_quiz.sql)

const sessionStatus = z.enum(['lobby', 'running', 'finished', 'confirmed']);

export const sessionSettingsSchema = z.object({
  question_count: z.number(),
  seconds_per_question: z.number(),
  pass_threshold: z.number(),
  show_real_names: z.boolean().default(false),
});

/** public.teacher_session_state() — teacher live page (T5) and projector (P1–P3). */
export const teacherSessionStateSchema = z.object({
  id: z.string(),
  lesson_id: z.string(),
  status: sessionStatus,
  settings: sessionSettingsSchema,
  current_index: z.number(),
  total: z.number(),
  question_deadline: z.string().nullable(),
  paused_remaining_ms: z.number().nullable(),
  show_podium: z.boolean(),
  results_ready: z.boolean(),
  server_now: z.string(),
  code: z.string().nullable(),
  code_expires_at: z.string(),
  group_size: z.number(),
  participants: z.array(
    z.object({
      user_id: z.string(),
      full_name: z.string(),
      nickname: z.string().nullable(),
      joined_at: z.string(),
      answered_current: z.boolean(),
    }),
  ),
  per_question: z.array(
    z.object({
      question_id: z.string(),
      position: z.number(),
      answered: z.number(),
      correct: z.number(),
    }),
  ),
  flags: z.number(),
});

export type TeacherSessionState = z.infer<typeof teacherSessionStateSchema>;

/** public.student_quiz_state() — student phone (S3 waiting room, S4 question). */
export const studentQuizStateSchema = z.object({
  id: z.string(),
  lesson_id: z.string(),
  status: sessionStatus,
  current_index: z.number(),
  total: z.number(),
  seconds_per_question: z.number(),
  question_deadline: z.string().nullable(),
  paused: z.boolean(),
  results_ready: z.boolean(),
  server_now: z.string(),
  answered: z.boolean(),
  participants: z.number(),
  question: z
    .object({
      id: z.string(),
      type: z.enum(QUESTION_TYPES),
      text: z.string(),
      source: z.enum(QUESTION_SOURCES),
      source_ref: z.string().nullable(),
      options: z.array(z.string()),
    })
    .nullable(),
});

export type StudentQuizState = z.infer<typeof studentQuizStateSchema>;

export const JOIN_ERRORS = [
  'invalid_code',
  'other_device',
  'device_in_use',
  'rate_limited',
  'invalid_device',
  'not_signed_in',
] as const;
export type JoinError = (typeof JOIN_ERRORS)[number];

/** Milliseconds left until `deadline`, corrected for the difference between server and device clocks. */
export function remainingMs(
  deadline: string | null,
  serverNow: string,
  receivedAt: number,
  now: number,
): number {
  if (!deadline) return 0;
  const offset = Date.parse(serverNow) - receivedAt;
  return Math.max(0, Date.parse(deadline) - (now + offset));
}

/** Extracts the 6-digit join code from typed text or a scanned QR (dochadzka://join?code=123456). */
export function parseJoinCode(input: string): string | null {
  const fromUrl = /[?&]code=(\d{6})(?!\d)/.exec(input)?.[1];
  if (fromUrl) return fromUrl;
  if (/[a-z]+:\/\//i.test(input)) return null;
  const digits = input.replace(/[\s-]/g, '');
  return /^\d{6}$/.test(digits) ? digits : null;
}

/** lesson_materials.extracted_text for kind = 'audio': one recorded part and its transcript. */
export const audioPartSchema = z.object({
  /** Seconds from the start of the lesson's recording to the start of this part. */
  offsetSec: z
    .number()
    .nonnegative()
    .max(6 * 3600),
  durationSec: z
    .number()
    .positive()
    .max(15 * 60),
  /** ref = "mm:ss" from the start of the recording. */
  chunks: z.array(materialChunkSchema),
});

export type AudioPartText = z.infer<typeof audioPartSchema>;

/** The recorder starts a new, self-contained file this often (each part stays far below 25 MB). */
export const RECORDING_PART_SECONDS = 180;
export const MAX_AUDIO_PART_BYTES = 25 * 1024 * 1024;

/** All parts' transcripts in recording order, ready for question generation. */
export function mergeTranscript(parts: AudioPartText[]): MaterialChunk[] {
  return [...parts].sort((a, b) => a.offsetSec - b.offsetSec).flatMap((p) => p.chunks);
}

/** Total recorded time: the end of the last part. A new part continues from here. */
export function recordedSeconds(parts: Pick<AudioPartText, 'offsetSec' | 'durationSec'>[]): number {
  return parts.reduce((max, p) => Math.max(max, p.offsetSec + p.durationSec), 0);
}
