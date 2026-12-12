import type { GeneratedQuestion } from '@dochadzka/shared/schemas';
import {
  GenerationError,
  type GenerationInput,
  type GenerationResult,
  type QuestionGenerator,
} from './types';

/**
 * Offline generator for development and tests (AI_PROVIDER=mock). Builds simple, valid questions
 * from the slide text so the whole flow works without an API key. Not used in production.
 */
export class MockQuestionGenerator implements QuestionGenerator {
  async generate(input: GenerationInput): Promise<GenerationResult> {
    // Slides and transcript segments are both material; `source` says where each question came from.
    const slides = [
      ...input.slides.map((c) => ({ ...c, source: 'slide' as const })),
      ...input.transcript.map((c) => ({ ...c, source: 'recording' as const })),
    ].filter((s) => s.text.trim().length > 0);
    if (slides.length === 0) throw new GenerationError('No lesson material', 'no_material');

    const avoid = new Set(input.avoid);
    const firstLine = (t: string) => t.split('\n')[0]!.trim().slice(0, 120);
    const where = (c: { source: 'slide' | 'recording'; ref: string }) =>
      c.source === 'slide' ? `Na snímke ${c.ref}` : `V nahrávke v čase ${c.ref}`;
    const questions: GeneratedQuestion[] = [];

    for (let i = 0; questions.length < input.count && i < slides.length * 3; i++) {
      const slide = slides[i % slides.length]!;
      const others = slides.filter((s) => s !== slide).map((s) => firstLine(s.text));
      const useTf =
        input.types.includes('true_false') && (i % 4 === 3 || !input.types.includes('single'));
      const difficulty = (['easy', 'medium', 'hard'] as const)[i % 3]!;
      let q: GeneratedQuestion;
      if (useTf || others.length < 3) {
        q = {
          type: 'true_false',
          text: `${where(slide)} (pokus ${i + 1}) sa hovorí o téme „${firstLine(slide.text)}“.`,
          options: ['Pravda', 'Nepravda'],
          correct_index: 0,
          source: slide.source,
          source_ref: slide.ref,
          difficulty,
        };
      } else {
        const correct = firstLine(slide.text);
        const distractors = [...new Set(others.filter((o) => o !== correct))].slice(0, 3);
        if (distractors.length < 3) continue;
        const pos = i % 4;
        const options = [...distractors];
        options.splice(pos, 0, correct);
        q = {
          type: 'single',
          text: `Ktorá téma zaznela ${where(slide).toLowerCase()}? (${i + 1})`,
          options,
          correct_index: pos,
          source: slide.source,
          source_ref: slide.ref,
          difficulty,
        };
      }
      if (!avoid.has(q.text)) questions.push(q);
    }
    return { questions, usage: { model: 'mock', inputTokens: 0, outputTokens: 0 } };
  }
}
