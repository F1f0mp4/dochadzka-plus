/**
 * Domain enums and row types. Mirrors supabase/migrations/*_init.sql.
 * After linking a Supabase project, `pnpm db:types` writes generated client types
 * to src/db/database.types.ts; these hand-written types stay as the app-facing API.
 */

export const USER_ROLES = ['student', 'teacher', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const LESSON_TYPES = ['lecture', 'seminar', 'lab'] as const;
export type LessonType = (typeof LESSON_TYPES)[number];

export const MATERIAL_KINDS = ['slides', 'audio'] as const;
export type MaterialKind = (typeof MATERIAL_KINDS)[number];

export const MATERIAL_STATUSES = ['uploaded', 'processing', 'ready', 'failed'] as const;
export type MaterialStatus = (typeof MATERIAL_STATUSES)[number];

export const QUESTION_TYPES = ['single', 'true_false'] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const QUESTION_SOURCES = ['slide', 'recording', 'manual'] as const;
export type QuestionSource = (typeof QUESTION_SOURCES)[number];

export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const SESSION_STATUSES = ['lobby', 'running', 'finished', 'confirmed'] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

export const ATTENDANCE_STATUSES = ['present', 'absent', 'excused'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const ATTENDANCE_SOURCES = ['quiz', 'override'] as const;
export type AttendanceSource = (typeof ATTENDANCE_SOURCES)[number];

export const BADGE_KEYS = ['perfect_week', 'top3', 'perfect_score', 'streak_10'] as const;
export type BadgeKey = (typeof BADGE_KEYS)[number];

export const LOCALES = ['sk', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'sk';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  isic_number: string | null;
  nickname: string | null;
  locale: Locale;
  show_real_name: boolean;
  notifications_enabled: boolean;
}

export interface Subject {
  id: string;
  faculty_id: string;
  name: string;
  code: string;
  min_attendance_pct: number;
}

export interface Lesson {
  id: string;
  subject_id: string;
  group_id: string;
  teacher_id: string;
  title: string;
  type: LessonType;
  starts_at: string;
  ends_at: string;
  room: string;
}

export interface QuizSettings {
  question_count: number;
  seconds_per_question: number;
  pass_threshold: number;
}

export const DEFAULT_QUIZ_SETTINGS: QuizSettings = {
  question_count: 8,
  seconds_per_question: 30,
  pass_threshold: 0.3,
};
