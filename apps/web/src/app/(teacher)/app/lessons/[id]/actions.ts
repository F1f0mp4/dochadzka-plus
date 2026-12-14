'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { lessonQuizSettingsSchema } from '@dochadzka/shared/schemas';
import { requireTeacher } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { getLessonDetail, updateQuizSettings } from '@/server/lessons';
import { processUploadedSlides } from '@/server/materials';
import { deleteRecording, processAudioPart, retryAudioPart } from '@/server/recording';
import {
  deleteQuestion,
  generateForLesson,
  regenerateQuestion,
  saveQuestion,
  setApproved,
  type GenerateOutcome,
} from '@/server/questions';

// Any 8-4-4-4-12 hex id: Postgres accepts ids that are not RFC 4122 UUIDs (the seed derives them with md5()).
const uuid = z.guid();

/** Every action: signed-in teacher, owns the lesson, and the lesson is not in a live quiz. */
async function guard(lessonId: string) {
  const profile = await requireTeacher();
  if (!uuid.safeParse(lessonId).success) return null;
  const lesson = await getLessonDetail(lessonId, profile.id);
  if (!lesson) return null;
  return { profile, lesson };
}

function refresh(lessonId: string) {
  revalidatePath(`/app/lessons/${lessonId}`, 'layout');
  revalidatePath('/app');
}

export async function processSlidesAction(lessonId: string, storagePath: string, fileName: string) {
  const ctx = await guard(lessonId);
  if (!ctx) return { ok: false as const, error: 'failed' as const };
  if (ctx.lesson.locked) return { ok: false as const, error: 'locked' as const };
  const result = await processUploadedSlides({ lessonId, storagePath, fileName });
  refresh(lessonId);
  return result;
}

/** One recorded part was uploaded to Storage: store it and transcribe it. */
export async function processAudioPartAction(
  lessonId: string,
  part: { storagePath: string; mimeType: string; offsetSec: number; durationSec: number },
) {
  const ctx = await guard(lessonId);
  if (!ctx) return { ok: false as const, error: 'invalid' as const };
  const result = await processAudioPart({ lessonId, ...part });
  refresh(lessonId);
  return result;
}

export async function retryAudioPartAction(lessonId: string, materialId: string) {
  const ctx = await guard(lessonId);
  if (!ctx || !uuid.safeParse(materialId).success)
    return { ok: false as const, error: 'invalid' as const };
  const result = await retryAudioPart(lessonId, materialId);
  refresh(lessonId);
  return result;
}

export async function deleteRecordingAction(lessonId: string) {
  const ctx = await guard(lessonId);
  if (!ctx || ctx.lesson.locked) return { ok: false as const };
  const ok = await deleteRecording(lessonId);
  refresh(lessonId);
  return { ok };
}

export async function saveSettingsAction(lessonId: string, settings: unknown) {
  const ctx = await guard(lessonId);
  if (!ctx || ctx.lesson.locked) return { ok: false as const };
  const parsed = lessonQuizSettingsSchema.safeParse(settings);
  if (!parsed.success) return { ok: false as const };
  await updateQuizSettings(await createClient(), lessonId, parsed.data);
  refresh(lessonId);
  return { ok: true as const };
}

export async function generateAction(lessonId: string): Promise<GenerateOutcome> {
  const ctx = await guard(lessonId);
  if (!ctx) return { ok: false, error: 'not_found' };
  const result = await generateForLesson(lessonId, ctx.profile.id);
  refresh(lessonId);
  return result;
}

export async function regenerateAction(
  lessonId: string,
  questionId: string,
): Promise<GenerateOutcome> {
  const ctx = await guard(lessonId);
  if (!ctx || !uuid.safeParse(questionId).success) return { ok: false, error: 'not_found' };
  const result = await regenerateQuestion(questionId, lessonId, ctx.profile.id);
  refresh(lessonId);
  return result;
}

export async function saveQuestionAction(
  lessonId: string,
  questionId: string | null,
  draft: unknown,
) {
  const ctx = await guard(lessonId);
  if (!ctx || ctx.lesson.locked) return { ok: false as const, error: 'locked' as const };
  if (questionId && !uuid.safeParse(questionId).success)
    return { ok: false as const, error: 'invalid' as const };
  const result = await saveQuestion(lessonId, questionId, draft);
  refresh(lessonId);
  return result;
}

export async function deleteQuestionAction(lessonId: string, questionId: string) {
  const ctx = await guard(lessonId);
  if (!ctx || ctx.lesson.locked || !uuid.safeParse(questionId).success)
    return { ok: false as const };
  await deleteQuestion(lessonId, questionId);
  refresh(lessonId);
  return { ok: true as const };
}

export async function approveAction(
  lessonId: string,
  questionIds: string[] | 'all',
  approved = true,
) {
  const ctx = await guard(lessonId);
  if (!ctx || ctx.lesson.locked) return { ok: false as const };
  if (questionIds !== 'all' && !questionIds.every((id) => uuid.safeParse(id).success))
    return { ok: false as const };
  await setApproved(lessonId, questionIds, approved);
  refresh(lessonId);
  return { ok: true as const };
}
