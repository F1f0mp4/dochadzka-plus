import { generatedQuestionSchema, type GeneratedQuestion } from '@dochadzka/shared/schemas';
import type { GenerationInput } from './types';

/**
 * Validates model output question by question with the strict shared schema, and checks that every
 * source_ref points at material we actually sent. Invalid questions are dropped (and reported).
 */
export function validateQuestions(
  raw: unknown[],
  input: Pick<GenerationInput, 'slides' | 'transcript' | 'types' | 'avoid'>,
): { valid: GeneratedQuestion[]; rejected: number } {
  const slideRefs = new Set(input.slides.map((s) => s.ref));
  const transcriptRefs = new Set(input.transcript.map((s) => s.ref));
  const seen = new Set(input.avoid.map(normalize));
  const valid: GeneratedQuestion[] = [];

  for (const item of raw) {
    const parsed = generatedQuestionSchema.safeParse(normalizeShape(item));
    if (!parsed.success) continue;
    const q = parsed.data;
    const refs = q.source === 'slide' ? slideRefs : transcriptRefs;
    if (!refs.has(q.source_ref)) continue;
    if (!input.types.includes(q.type)) continue;
    const key = normalize(q.text);
    if (seen.has(key)) continue;
    seen.add(key);
    valid.push(q);
  }
  return { valid, rejected: raw.length - valid.length };
}

/** Tolerates "Snímka 12" / "slide 12" refs and stray whitespace — the model sometimes adds a label. */
function normalizeShape(item: unknown): unknown {
  if (!item || typeof item !== 'object') return item;
  const q = { ...(item as Record<string, unknown>) };
  if (typeof q.source_ref === 'string') {
    const ref = q.source_ref.trim();
    q.source_ref = q.source === 'slide' ? (/(\d+)\s*$/.exec(ref)?.[1] ?? ref) : ref;
  }
  return q;
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
