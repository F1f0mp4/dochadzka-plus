import 'server-only';
import type { ExtractedSlides } from '@dochadzka/shared/schemas';
import { createClient } from '@/lib/supabase/server';
import { extractSlides } from './extract';

export const SLIDES_BUCKET = 'slides';
export const MAX_SLIDES_BYTES = 50 * 1024 * 1024;

/** Storage path for a lesson's slides: `<lessonId>/<random>.<ext>` (matches the storage RLS policy). */
export function isLessonPath(lessonId: string, path: string): boolean {
  return path.startsWith(`${lessonId}/`) && !path.includes('..') && path.split('/').length === 2;
}

/**
 * Called after the browser uploaded a file to Storage: downloads it (as the teacher), extracts text
 * per slide and makes it the lesson's one slides material. The previous file is removed.
 */
export async function processUploadedSlides(input: {
  lessonId: string;
  storagePath: string;
  fileName: string;
}): Promise<
  | { ok: true; slides: number }
  | { ok: false; error: 'invalid' | 'tooLarge' | 'wrongType' | 'failed' }
> {
  if (!isLessonPath(input.lessonId, input.storagePath)) return { ok: false, error: 'invalid' };
  const supabase = await createClient();

  const { data: blob, error: dlError } = await supabase.storage
    .from(SLIDES_BUCKET)
    .download(input.storagePath);
  if (dlError || !blob) return { ok: false, error: 'failed' };
  if (blob.size > MAX_SLIDES_BYTES) {
    await supabase.storage.from(SLIDES_BUCKET).remove([input.storagePath]);
    return { ok: false, error: 'tooLarge' };
  }

  const { data: previous } = await supabase
    .from('lesson_materials')
    .select('id, storage_path')
    .eq('lesson_id', input.lessonId)
    .eq('kind', 'slides')
    .maybeSingle<{ id: string; storage_path: string }>();

  let extracted: ExtractedSlides;
  try {
    const { format, slides } = await extractSlides(new Uint8Array(await blob.arrayBuffer()));
    extracted = { fileName: input.fileName.slice(0, 200), sizeBytes: blob.size, format, slides };
  } catch (e) {
    await supabase.storage.from(SLIDES_BUCKET).remove([input.storagePath]);
    const wrongType = e instanceof Error && /PDF or PPTX|Not a PowerPoint/.test(e.message);
    return { ok: false, error: wrongType ? 'wrongType' : 'failed' };
  }

  const row = {
    storage_path: input.storagePath,
    extracted_text: extracted,
    status: 'ready' as const,
  };
  const { error } = previous
    ? await supabase.from('lesson_materials').update(row).eq('id', previous.id)
    : await supabase
        .from('lesson_materials')
        .insert({ ...row, lesson_id: input.lessonId, kind: 'slides' });
  if (error) {
    await supabase.storage.from(SLIDES_BUCKET).remove([input.storagePath]);
    return { ok: false, error: 'failed' };
  }
  if (previous && previous.storage_path !== input.storagePath) {
    await supabase.storage.from(SLIDES_BUCKET).remove([previous.storage_path]);
  }
  return { ok: true, slides: extracted.slides.length };
}
