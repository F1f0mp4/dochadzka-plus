import type { GenerationInput } from './types';

/** Upper bound on material sent in one request (~100k tokens). Larger decks are rejected, never silently cut. */
export const MAX_MATERIAL_CHARS = 400_000;

export const SYSTEM_PROMPT = `You write short multiple-choice quizzes that check whether university students understood today's lesson. Students answer on their phones in about 30 seconds per question, in Slovak. Scoring at least 30 % earns them attendance, so questions should reward paying attention, not trick them.

Rules for every question:
- Ask only about content that actually appears in the provided material. Never rely on outside knowledge the lecture did not cover.
- Exactly one option is clearly correct; the distractors are plausible to someone who did not follow the lesson but clearly wrong to someone who did.
- Write in natural, grammatical Slovak with correct diacritics. Keep the question under 200 characters and each option short.
- No trick questions, no "all/none of the above", no negations that are easy to misread.
- Cite the source: "slide" with the slide number from the material, or "recording" with the mm:ss timestamp of the transcript segment.
- Mix difficulties (roughly a third each of easy, medium and hard) and spread questions across the whole lesson rather than the first slides.
- Vary the position of the correct answer.
- type "single" has exactly 4 options; type "true_false" has exactly 2 options, ["Pravda", "Nepravda"].`;

function section(label: string, chunks: GenerationInput['slides'], refLabel: string): string {
  return chunks
    .filter((c) => c.text.trim())
    .map((c) => `<${label} ${refLabel}="${c.ref}">\n${c.text.trim()}\n</${label}>`)
    .join('\n');
}

export function materialSize(input: Pick<GenerationInput, 'slides' | 'transcript'>): number {
  return [...input.slides, ...input.transcript].reduce((n, c) => n + c.text.length, 0);
}

export function buildUserPrompt(input: GenerationInput): string {
  const types =
    input.types.length === 2
      ? 'Use mostly "single" questions; at most a quarter may be "true_false".'
      : `Use only "${input.types[0]}" questions.`;
  const parts = [
    `Lesson: ${input.lessonTitle} (subject: ${input.subjectName})`,
    '<slides>',
    section('slide', input.slides, 'number'),
    '</slides>',
  ];
  if (input.transcript.length > 0) {
    parts.push('<transcript>', section('segment', input.transcript, 'time'), '</transcript>');
  }
  if (input.avoid.length > 0) {
    parts.push(
      '<existing_questions>',
      ...input.avoid.map((q) => `- ${q}`),
      '</existing_questions>',
      'Do not repeat or closely paraphrase the existing questions; cover a different point of the lesson.',
    );
  }
  parts.push(`Write ${input.count} question${input.count === 1 ? '' : 's'}. ${types}`);
  return parts.join('\n');
}
