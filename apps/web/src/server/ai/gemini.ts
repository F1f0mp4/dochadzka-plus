import 'server-only';
import { z } from 'zod';
import {
  createInteraction,
  DEFAULT_GEMINI_MODEL,
  InteractionHttpError,
  isKeyError,
  type InteractionReply,
} from '@/server/gemini/interactions';
import { buildUserPrompt, materialSize, MAX_MATERIAL_CHARS, SYSTEM_PROMPT } from './prompt';
import {
  GenerationError,
  type GenerationInput,
  type GenerationResult,
  type QuestionGenerator,
} from './types';
import { validateQuestions } from './validate';

export { DEFAULT_GEMINI_MODEL };
const MAX_ATTEMPTS = 2;
/** Waits before retrying a "high demand" (503) or rate-limit (429) reply. */
const RETRY_DELAYS_MS = [2000, 5000];

/** Loose output shape; the strict rules (option counts, real source refs) are in validateQuestions(). */
const outputSchema = z.object({
  questions: z.array(
    z.object({
      type: z.enum(['single', 'true_false']),
      text: z.string(),
      options: z.array(z.string()),
      correct_index: z.number().int(),
      source: z.enum(['slide', 'recording']),
      source_ref: z.string(),
      difficulty: z.enum(['easy', 'medium', 'hard']),
    }),
  ),
});

const QUESTION_FIELDS = [
  'type',
  'text',
  'options',
  'correct_index',
  'source',
  'source_ref',
  'difficulty',
] as const;

/** The same shape as a JSON Schema for the Interactions API's response_format. */
export const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['single', 'true_false'] },
          text: { type: 'string' },
          options: { type: 'array', items: { type: 'string' } },
          correct_index: { type: 'integer' },
          source: { type: 'string', enum: ['slide', 'recording'] },
          source_ref: { type: 'string' },
          difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
        },
        required: [...QUESTION_FIELDS],
      },
    },
  },
  required: ['questions'],
};

/**
 * Question generation with Google Gemini (AI_PROVIDER=gemini, the default) over the Interactions
 * API. Same prompt, validation and retry rules as the Claude generator. Note: on Gemini's unpaid
 * quota Google may use submitted content (slide text, transcript) to improve its products.
 */
export class GeminiQuestionGenerator implements QuestionGenerator {
  private readonly model: string;

  constructor(
    private readonly apiKey: string,
    model?: string,
    private readonly retryDelaysMs: number[] = RETRY_DELAYS_MS,
  ) {
    this.model = model || DEFAULT_GEMINI_MODEL;
  }

  async generate(input: GenerationInput): Promise<GenerationResult> {
    if (materialSize(input) === 0) throw new GenerationError('No lesson material', 'no_material');
    if (materialSize(input) > MAX_MATERIAL_CHARS)
      throw new GenerationError('Lesson material is too large', 'too_large');

    const usage = { model: this.model, inputTokens: 0, outputTokens: 0 };
    const collected: GenerationResult['questions'] = [];

    // Retry only for the questions still missing (invalid JSON or questions that failed validation).
    for (let attempt = 0; attempt < MAX_ATTEMPTS && collected.length < input.count; attempt++) {
      const request: GenerationInput = {
        ...input,
        count: input.count - collected.length,
        avoid: [...input.avoid, ...collected.map((q) => q.text)],
      };
      const reply = await this.call(buildUserPrompt(request));
      usage.inputTokens += reply.usage.inputTokens;
      usage.outputTokens += reply.usage.outputTokens;
      if (reply.status === 'failed')
        throw new GenerationError('Gemini interaction failed', 'provider');

      let parsed: z.infer<typeof outputSchema> | null = null;
      try {
        const result = outputSchema.safeParse(JSON.parse(reply.text));
        if (result.success) parsed = result.data;
      } catch {
        // Invalid or empty JSON: the next attempt asks again.
      }
      if (!parsed) continue;
      const { valid } = validateQuestions(parsed.questions, request);
      collected.push(...valid.slice(0, request.count));
    }

    if (collected.length === 0)
      throw new GenerationError('No valid questions were generated', 'invalid_output');
    return { questions: collected, usage };
  }

  private async call(userPrompt: string): Promise<InteractionReply> {
    try {
      return await createInteraction({
        apiKey: this.apiKey,
        model: this.model,
        systemInstruction: SYSTEM_PROMPT,
        input: userPrompt,
        schema: RESPONSE_SCHEMA,
        maxOutputTokens: 16000,
        retryDelaysMs: this.retryDelaysMs,
      });
    } catch (e) {
      if (e instanceof InteractionHttpError) {
        if (isKeyError(e))
          throw new GenerationError('Gemini API key is missing or invalid', 'not_configured');
        console.error(e.message);
        throw new GenerationError(`Gemini API error ${e.status}`, 'provider');
      }
      throw e;
    }
  }
}
