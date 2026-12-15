import 'server-only';
import {
  MAX_AUDIO_PART_BYTES,
  audioPartSchema,
  type AudioPartText,
  type MaterialChunk,
} from '@dochadzka/shared/schemas';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { providerEnv } from './demo';
import { isLessonPath } from './materials';
import { getSpeechToText, transcribeRecording, TranscriptionError } from './stt';

export const AUDIO_BUCKET = 'audio';
/** Types the audio bucket accepts (codec parameters such as ";codecs=opus" are stripped). */
const AUDIO_TYPES = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav'];

export type RecordingPart = {
  id: string;
  status: 'uploaded' | 'processing' | 'ready' | 'failed';
  offsetSec: number;
  durationSec: number;
  chunks: MaterialChunk[];
  audioDeleted: boolean;
};

export type TranscribeError = 'invalid' | 'tooLarge' | 'notConfigured' | 'rateLimited' | 'failed';

export function baseAudioType(mimeType: string): string | null {
  const base = mimeType.split(';')[0]!.trim().toLowerCase();
  return AUDIO_TYPES.includes(base) ? base : null;
}

function toError(e: unknown): TranscribeError {
  if (e instanceof TranscriptionError) {
    if (e.code === 'not_configured') return 'notConfigured';
    if (e.code === 'too_large') return 'tooLarge';
    if (e.code === 'rate_limited') return 'rateLimited';
  }
  console.error('transcription failed', e);
  return 'failed';
}

async function transcribeStored(storagePath: string, mimeType: string, offsetSec: number) {
  const supabase = await createClient();
  const { data: blob, error } = await supabase.storage.from(AUDIO_BUCKET).download(storagePath);
  if (error || !blob) throw new Error(`download failed: ${error?.message}`);
  if (blob.size > MAX_AUDIO_PART_BYTES) throw new TranscriptionError('part too large', 'too_large');
  return transcribeRecording(getSpeechToText(await providerEnv()), [
    {
      data: new Uint8Array(await blob.arrayBuffer()),
      mimeType,
      fileName: storagePath.split('/')[1]!,
      offsetSec,
    },
  ]);
}

/**
 * Called after the browser uploaded one recorded part to Storage. Stores the part, transcribes it
 * (Groq Whisper by default) and returns the new transcript chunks. A failed transcription keeps the
 * audio so it can be retried until the 7-day deletion.
 */
export async function processAudioPart(input: {
  lessonId: string;
  storagePath: string;
  mimeType: string;
  offsetSec: number;
  durationSec: number;
}): Promise<
  { ok: true; part: RecordingPart } | { ok: false; error: TranscribeError; part?: RecordingPart }
> {
  const mimeType = baseAudioType(input.mimeType);
  const shape = audioPartSchema.safeParse({
    offsetSec: input.offsetSec,
    durationSec: input.durationSec,
    chunks: [],
  });
  if (!mimeType || !shape.success || !isLessonPath(input.lessonId, input.storagePath)) {
    return { ok: false, error: 'invalid' };
  }
  const supabase = await createClient();
  const text: AudioPartText = shape.data;
  const { data: row, error } = await supabase
    .from('lesson_materials')
    .insert({
      lesson_id: input.lessonId,
      kind: 'audio',
      storage_path: input.storagePath,
      status: 'processing',
      extracted_text: text,
    })
    .select('id')
    .single<{ id: string }>();
  if (error || !row) {
    await supabase.storage.from(AUDIO_BUCKET).remove([input.storagePath]);
    return { ok: false, error: 'failed' };
  }
  return transcribeRow(row.id, input.storagePath, mimeType, text);
}

async function transcribeRow(
  id: string,
  storagePath: string,
  mimeType: string,
  text: AudioPartText,
) {
  const supabase = await createClient();
  try {
    const chunks = await transcribeStored(storagePath, mimeType, text.offsetSec);
    const ready = { ...text, chunks };
    await supabase
      .from('lesson_materials')
      .update({ status: 'ready', extracted_text: ready })
      .eq('id', id);
    return { ok: true as const, part: toPart(id, 'ready', ready, false) };
  } catch (e) {
    await supabase.from('lesson_materials').update({ status: 'failed' }).eq('id', id);
    return { ok: false as const, error: toError(e), part: toPart(id, 'failed', text, false) };
  }
}

/** Retries a failed part while its audio still exists. */
export async function retryAudioPart(lessonId: string, materialId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('lesson_materials')
    .select('id, storage_path, extracted_text')
    .eq('id', materialId)
    .eq('lesson_id', lessonId)
    .eq('kind', 'audio')
    .maybeSingle<{ id: string; storage_path: string | null; extracted_text: unknown }>();
  const text = audioPartSchema.safeParse(data?.extracted_text);
  if (!data?.storage_path || !text.success)
    return { ok: false as const, error: 'invalid' as const };
  await supabase.from('lesson_materials').update({ status: 'processing' }).eq('id', data.id);
  const ext = data.storage_path.split('.').pop();
  const mime =
    ext === 'ogg' ? 'audio/ogg' : ext === 'm4a' || ext === 'mp4' ? 'audio/mp4' : 'audio/webm';
  return transcribeRow(data.id, data.storage_path, mime, { ...text.data, chunks: [] });
}

/** "Vymazať nahrávku": removes every part's audio and transcript for the lesson. */
export async function deleteRecording(lessonId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('lesson_materials')
    .select('id, storage_path')
    .eq('lesson_id', lessonId)
    .eq('kind', 'audio')
    .returns<{ id: string; storage_path: string | null }[]>();
  const paths = (data ?? []).flatMap((r) => (r.storage_path ? [r.storage_path] : []));
  if (paths.length) {
    const { error } = await supabase.storage.from(AUDIO_BUCKET).remove(paths);
    if (error) return false;
  }
  const { error } = await supabase
    .from('lesson_materials')
    .delete()
    .eq('lesson_id', lessonId)
    .eq('kind', 'audio');
  return !error;
}

export function toPart(
  id: string,
  status: string,
  text: AudioPartText,
  audioDeleted: boolean,
): RecordingPart {
  return {
    id,
    status: status as RecordingPart['status'],
    offsetSec: text.offsetSec,
    durationSec: text.durationSec,
    chunks: text.chunks,
    audioDeleted,
  };
}

/**
 * GDPR: deletes audio files whose 7 days are up. The transcript stays (it is what question
 * generation uses). Needs SUPABASE_SECRET_KEY; run daily (see vercel.json).
 */
export async function purgeExpiredAudio(
  now = new Date(),
): Promise<{ deleted: number; skipped?: 'not_configured' }> {
  const admin = createAdminClient();
  if (!admin) return { deleted: 0, skipped: 'not_configured' };
  let deleted = 0;
  for (;;) {
    const { data, error } = await admin
      .from('lesson_materials')
      .select('id, storage_path')
      .eq('kind', 'audio')
      .not('storage_path', 'is', null)
      .lte('delete_after', now.toISOString())
      .limit(500)
      .returns<{ id: string; storage_path: string }[]>();
    if (error) throw error;
    if (!data.length) return { deleted };
    const { error: removeError } = await admin.storage
      .from(AUDIO_BUCKET)
      .remove(data.map((r) => r.storage_path));
    if (removeError) throw removeError;
    const { error: updateError } = await admin
      .from('lesson_materials')
      .update({ storage_path: null, audio_deleted_at: now.toISOString() })
      .in(
        'id',
        data.map((r) => r.id),
      );
    if (updateError) throw updateError;
    deleted += data.length;
  }
}
