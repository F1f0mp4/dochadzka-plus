import 'server-only';
import type { QuestionType } from '@dochadzka/shared';
import {
  questionDraftSchema,
  type GeneratedQuestion,
  type QuestionDraft,
} from '@dochadzka/shared/schemas';
import { createClient } from '@/lib/supabase/server';
import { GenerationError, getQuestionGenerator, type GenerationInput } from './ai';
import { providerEnv } from './demo';
import { getLessonDetail, type LessonDetail } from './lessons';

export type ReviewQuestion = QuestionDraft & {
  id: string;
  source: 'slide' | 'recording' | 'manual';
  source_ref: string | null;
  approved: boolean;
  position: number;
};

type QuestionRow = {
  id: string;
  type: QuestionType;
  text: string;
  options: string[];
  source: ReviewQuestion['source'];
  source_ref: string | null;
  difficulty: ReviewQuestion['difficulty'];
  approved: boolean;
  position: number;
  question_keys: { correct_index: number } | null;
};

export async function listQuestions(lessonId: string): Promise<ReviewQuestion[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('questions')
    .select(
      'id, type, text, options, source, source_ref, difficulty, approved, position, question_keys(correct_index)',
    )
    .eq('lesson_id', lessonId)
    .order('position')
    .order('created_at')
    .returns<QuestionRow[]>();
  if (error) throw error;
  return data.map(({ question_keys, ...q }) => ({
    ...q,
    correct_index: question_keys?.correct_index ?? 0,
  }));
}

/** Questions can come from the slides, the recording transcript, or both. */
export function hasMaterial(lesson: Pick<LessonDetail, 'slides' | 'recording'>): boolean {
  return (
    !!lesson.slides?.slides.some((s) => s.text.trim()) ||
    lesson.recording.transcript.some((c) => c.text.trim())
  );
}

export type GenerateOutcome =
  | { ok: true; created: number; requested: number }
  | { ok: false; error: GenerationError['code'] | 'not_found' | 'locked' };

async function loadInput(lessonId: string, teacherId: string) {
  const lesson = await getLessonDetail(lessonId, teacherId);
  if (!lesson) return { error: 'not_found' as const };
  if (lesson.locked) return { error: 'locked' as const };
  if (!hasMaterial(lesson)) return { error: 'no_material' as const };
  return { lesson };
}

async function logUsage(
  lessonId: string,
  usage: { model: string; inputTokens: number; outputTokens: number },
  purpose: string,
) {
  const supabase = await createClient();
  // Cost tracking must never block the teacher; a failed insert is only logged.
  const { error } = await supabase.from('ai_usage').insert({
    lesson_id: lessonId,
    model: usage.model,
    input_tokens: usage.inputTokens,
    output_tokens: usage.outputTokens,
    purpose,
  });
  if (error) console.error('ai_usage insert failed', error.message);
}

async function insertQuestions(
  lessonId: string,
  questions: GeneratedQuestion[],
  startPosition: number,
) {
  const supabase = await createClient();
  const rows = questions.map((q, i) => ({
    lesson_id: lessonId,
    type: q.type,
    text: q.text,
    options: q.options,
    source: q.source,
    source_ref: q.source_ref,
    difficulty: q.difficulty,
    approved: false,
    position: startPosition + i,
  }));
  const { data, error } = await supabase
    .from('questions')
    .insert(rows)
    .select('id')
    .returns<{ id: string }[]>();
  if (error) throw error;
  const keys = data.map((row, i) => ({
    question_id: row.id,
    correct_index: questions[i]!.correct_index,
  }));
  const { error: keyError } = await supabase.from('question_keys').insert(keys);
  if (keyError) {
    await supabase
      .from('questions')
      .delete()
      .in(
        'id',
        data.map((r) => r.id),
      );
    throw keyError;
  }
}

function asGenerationError(e: unknown): GenerateOutcome {
  if (e instanceof GenerationError) return { ok: false, error: e.code };
  console.error('question generation failed', e);
  return { ok: false, error: 'provider' };
}

/**
 * Generates the lesson's quiz questions. Unapproved AI questions are replaced; approved and manual
 * questions are kept and count towards the requested number.
 */
export async function generateForLesson(
  lessonId: string,
  teacherId: string,
): Promise<GenerateOutcome> {
  const loaded = await loadInput(lessonId, teacherId);
  if ('error' in loaded) return { ok: false, error: loaded.error! };
  const { lesson } = loaded;
  const supabase = await createClient();

  const existing = await listQuestions(lessonId);
  const kept = existing.filter((q) => q.approved || q.source === 'manual');
  const requested = Math.max(1, lesson.settings.question_count - kept.length);

  const input: GenerationInput = {
    lessonTitle: lesson.title,
    subjectName: lesson.subject?.name ?? '',
    slides: lesson.slides?.slides ?? [],
    transcript: lesson.recording.transcript,
    count: requested,
    types: lesson.settings.question_types,
    avoid: kept.map((q) => q.text),
  };

  try {
    const result = await getQuestionGenerator(await providerEnv()).generate(input);
    await logUsage(lessonId, result.usage, 'generate');
    const replaced = existing.filter((q) => !q.approved && q.source !== 'manual').map((q) => q.id);
    if (replaced.length > 0) {
      const { error } = await supabase.from('questions').delete().in('id', replaced);
      if (error) throw error;
    }
    const nextPosition = kept.reduce((m, q) => Math.max(m, q.position), -1) + 1;
    await insertQuestions(lessonId, result.questions, nextPosition);
    return { ok: true, created: result.questions.length, requested };
  } catch (e) {
    return asGenerationError(e);
  }
}

/** Replaces one question with a new AI question in the same position (approval is reset). */
export async function regenerateQuestion(
  questionId: string,
  lessonId: string,
  teacherId: string,
): Promise<GenerateOutcome> {
  const loaded = await loadInput(lessonId, teacherId);
  if ('error' in loaded) return { ok: false, error: loaded.error! };
  const { lesson } = loaded;
  const existing = await listQuestions(lessonId);
  const target = existing.find((q) => q.id === questionId);
  if (!target) return { ok: false, error: 'not_found' };

  try {
    const result = await getQuestionGenerator(await providerEnv()).generate({
      lessonTitle: lesson.title,
      subjectName: lesson.subject?.name ?? '',
      slides: lesson.slides?.slides ?? [],
      transcript: lesson.recording.transcript,
      count: 1,
      types: [target.type],
      avoid: existing.map((q) => q.text),
    });
    await logUsage(lessonId, result.usage, 'regenerate');
    const q = result.questions[0]!;
    const supabase = await createClient();
    const { error } = await supabase
      .from('questions')
      .update({
        type: q.type,
        text: q.text,
        options: q.options,
        source: q.source,
        source_ref: q.source_ref,
        difficulty: q.difficulty,
        approved: false,
      })
      .eq('id', questionId);
    if (error) throw error;
    const { error: keyError } = await supabase
      .from('question_keys')
      .upsert({ question_id: questionId, correct_index: q.correct_index });
    if (keyError) throw keyError;
    return { ok: true, created: 1, requested: 1 };
  } catch (e) {
    return asGenerationError(e);
  }
}

/** Creates (id = null) or updates a question the teacher wrote or edited. Saving counts as approval. */
export async function saveQuestion(lessonId: string, id: string | null, draft: unknown) {
  const parsed = questionDraftSchema.safeParse(draft);
  if (!parsed.success) return { ok: false as const, error: 'invalid' as const };
  const q = parsed.data;
  const supabase = await createClient();
  const fields = {
    type: q.type,
    text: q.text,
    options: q.options,
    difficulty: q.difficulty,
    approved: true,
  };

  if (id) {
    const { error } = await supabase
      .from('questions')
      .update(fields)
      .eq('id', id)
      .eq('lesson_id', lessonId);
    if (error) throw error;
    const { error: keyError } = await supabase
      .from('question_keys')
      .upsert({ question_id: id, correct_index: q.correct_index });
    if (keyError) throw keyError;
    return { ok: true as const };
  }

  const { data: last } = await supabase
    .from('questions')
    .select('position')
    .eq('lesson_id', lessonId)
    .order('position', { ascending: false })
    .limit(1)
    .maybeSingle<{ position: number }>();
  const { data, error } = await supabase
    .from('questions')
    .insert({
      ...fields,
      lesson_id: lessonId,
      source: 'manual',
      source_ref: null,
      position: (last?.position ?? -1) + 1,
    })
    .select('id')
    .single<{ id: string }>();
  if (error) throw error;
  const { error: keyError } = await supabase
    .from('question_keys')
    .insert({ question_id: data.id, correct_index: q.correct_index });
  if (keyError) {
    await supabase.from('questions').delete().eq('id', data.id);
    throw keyError;
  }
  return { ok: true as const };
}

export async function deleteQuestion(lessonId: string, id: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from('questions')
    .delete()
    .eq('id', id)
    .eq('lesson_id', lessonId);
  if (error) throw error;
}

export async function setApproved(lessonId: string, ids: string[] | 'all', approved: boolean) {
  const supabase = await createClient();
  let q = supabase.from('questions').update({ approved }).eq('lesson_id', lessonId);
  if (ids !== 'all') q = q.in('id', ids);
  const { error } = await q;
  if (error) throw error;
}
