import 'server-only';
import {
  DEFAULT_LESSON_QUIZ_SETTINGS,
  audioPartSchema,
  extractedSlidesSchema,
  mergeTranscript,
  recordedSeconds,
  type MaterialChunk,
  lessonQuizSettingsSchema,
  type ExtractedSlides,
  type LessonQuizSettings,
} from '@dochadzka/shared/schemas';
import { attendancePercent } from '@dochadzka/shared/scoring';
import type { AttendanceStatus, LessonType } from '@dochadzka/shared';
import { createClient } from '@/lib/supabase/server';
import { toPart, type RecordingPart } from './recording';

type Db = Awaited<ReturnType<typeof createClient>>;

export type LessonSummary = {
  id: string;
  title: string;
  type: LessonType;
  starts_at: string;
  ends_at: string;
  room: string;
  subject: { name: string; code: string } | null;
  group: { name: string } | null;
  questionCount: number;
  approvedCount: number;
  status: 'not_ready' | 'ready' | 'live' | 'quiz_done';
};

type LessonRow = {
  id: string;
  title: string;
  type: LessonType;
  starts_at: string;
  ends_at: string;
  room: string;
  subjects: { name: string; code: string } | null;
  groups: { name: string } | null;
  questions: { approved: boolean }[];
  quiz_sessions: { status: string }[];
};

const SUMMARY_SELECT =
  'id, title, type, starts_at, ends_at, room, subjects(name, code), groups(name), questions(approved), quiz_sessions(status)';

function toSummary(l: LessonRow): LessonSummary {
  const approvedCount = l.questions.filter((q) => q.approved).length;
  const status = l.quiz_sessions.some((s) => s.status === 'lobby' || s.status === 'running')
    ? 'live'
    : l.quiz_sessions.some((s) => s.status === 'finished' || s.status === 'confirmed')
      ? 'quiz_done'
      : l.questions.length > 0 && approvedCount === l.questions.length
        ? 'ready'
        : 'not_ready';
  return {
    id: l.id,
    title: l.title,
    type: l.type,
    starts_at: l.starts_at,
    ends_at: l.ends_at,
    room: l.room,
    subject: l.subjects,
    group: l.groups,
    questionCount: l.questions.length,
    approvedCount,
    status,
  };
}

/** Teacher's lessons whose start lies in [from, to), ordered by start. */
export async function listLessons(teacherId: string, range: { from?: Date; to?: Date } = {}) {
  const supabase = await createClient();
  let q = supabase.from('lessons').select(SUMMARY_SELECT).eq('teacher_id', teacherId);
  if (range.from) q = q.gte('starts_at', range.from.toISOString());
  if (range.to) q = q.lt('starts_at', range.to.toISOString());
  const { data, error } = await q.order('starts_at').returns<LessonRow[]>();
  if (error) throw error;
  return data.map(toSummary);
}

export type SubjectAttendance = {
  name: string;
  code: string;
  percent: number | null;
  lessons: number;
};

/** Average attendance per subject over the teacher's past lessons (excused lessons are not counted). */
export async function subjectAttendance(teacherId: string): Promise<SubjectAttendance[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('lessons')
    .select('subject_id, subjects(name, code), attendance(status)')
    .eq('teacher_id', teacherId)
    .lt('starts_at', new Date().toISOString())
    .returns<
      {
        subject_id: string;
        subjects: { name: string; code: string } | null;
        attendance: { status: AttendanceStatus }[];
      }[]
    >();
  if (error) throw error;

  const bySubject = new Map<
    string,
    { name: string; code: string; statuses: AttendanceStatus[]; lessons: number }
  >();
  for (const l of data) {
    const entry = bySubject.get(l.subject_id) ?? {
      name: l.subjects?.name ?? '',
      code: l.subjects?.code ?? '',
      statuses: [],
      lessons: 0,
    };
    if (l.attendance.length > 0) entry.lessons += 1;
    entry.statuses.push(...l.attendance.map((a) => a.status));
    bySubject.set(l.subject_id, entry);
  }
  return [...bySubject.values()]
    .map((s) => ({
      name: s.name,
      code: s.code,
      lessons: s.lessons,
      percent: s.statuses.length > 0 ? attendancePercent(s.statuses) : null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'sk'));
}

export type LessonDetail = LessonSummary & {
  settings: LessonQuizSettings;
  slides: (ExtractedSlides & { status: string; storagePath: string; materialId: string }) | null;
  slidesStatus: 'none' | 'uploaded' | 'processing' | 'ready' | 'failed';
  /** Phase 5: recorded parts (oldest first), the merged transcript and where a new part continues. */
  recording: { parts: RecordingPart[]; transcript: MaterialChunk[]; totalSec: number };
  locked: boolean;
};

/** Lesson with preparation data, or null when it does not exist or is not the teacher's (RLS). */
export async function getLessonDetail(
  lessonId: string,
  teacherId: string,
): Promise<LessonDetail | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('lessons')
    .select(
      `${SUMMARY_SELECT}, teacher_id, quiz_settings, lesson_materials(id, kind, status, storage_path, extracted_text, audio_deleted_at)`,
    )
    .eq('id', lessonId)
    .maybeSingle()
    .overrideTypes<
      LessonRow & {
        teacher_id: string;
        quiz_settings: unknown;
        lesson_materials: {
          id: string;
          kind: string;
          status: string;
          storage_path: string | null;
          extracted_text: unknown;
          audio_deleted_at: string | null;
        }[];
      },
      { merge: false }
    >();
  if (error) throw error;
  if (!data || data.teacher_id !== teacherId) return null;

  const material = data.lesson_materials.find((m) => m.kind === 'slides');
  const parsedSlides = material ? extractedSlidesSchema.safeParse(material.extracted_text) : null;
  const settings = lessonQuizSettingsSchema.safeParse(data.quiz_settings);
  const parts = data.lesson_materials
    .filter((m) => m.kind === 'audio')
    .flatMap((m) => {
      const text = audioPartSchema.safeParse(m.extracted_text);
      return text.success ? [toPart(m.id, m.status, text.data, !!m.audio_deleted_at)] : [];
    })
    .sort((a, b) => a.offsetSec - b.offsetSec);

  return {
    ...toSummary(data),
    settings: settings.success ? settings.data : DEFAULT_LESSON_QUIZ_SETTINGS,
    slides:
      material && parsedSlides?.success
        ? {
            ...parsedSlides.data,
            status: material.status,
            storagePath: material.storage_path ?? '',
            materialId: material.id,
          }
        : null,
    slidesStatus: (material?.status as LessonDetail['slidesStatus']) ?? 'none',
    recording: {
      parts,
      transcript: mergeTranscript(parts.filter((p) => p.status === 'ready')),
      totalSec: recordedSeconds(parts),
    },
    locked: data.quiz_sessions.some((s) => s.status === 'lobby' || s.status === 'running'),
  };
}

export async function updateQuizSettings(db: Db, lessonId: string, settings: LessonQuizSettings) {
  const { error } = await db.from('lessons').update({ quiz_settings: settings }).eq('id', lessonId);
  if (error) throw error;
}

/** Splits lessons into upcoming (not yet ended, soonest first) and past (most recent first). */
export function partitionLessons(lessons: LessonSummary[], now = Date.now()) {
  return {
    upcoming: lessons.filter((l) => new Date(l.ends_at).getTime() >= now),
    past: lessons.filter((l) => new Date(l.ends_at).getTime() < now).reverse(),
  };
}
