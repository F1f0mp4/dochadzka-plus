import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { buildUserPrompt, materialSize, MAX_MATERIAL_CHARS, SYSTEM_PROMPT } from './prompt';
import {
  GenerationError,
  type GenerationInput,
  type GenerationResult,
  type QuestionGenerator,
} from './types';
import { validateQuestions } from './validate';

export const DEFAULT_MODEL = 'claude-opus-5-5';

/**
 * Output shape sent to structured outputs. Kept loose on purpose (plain types and enums only);
 * the strict rules — option counts, ranges, real source refs — are checked by validateQuestions().
 */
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

const MAX_ATTEMPTS = 2;

export class ClaudeQuestionGenerator implements QuestionGenerator {
  private readonly client: Anthropic;
  private readonly model: string;

  constructor(opts: { apiKey?: string; model?: string } = {}) {
    // Zero-arg resolution: ANTHROPIC_API_KEY (or another configured credential) from the server env.
    this.client = new Anthropic(opts.apiKey ? { apiKey: opts.apiKey } : {});
    this.model = opts.model || DEFAULT_MODEL;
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
      let response;
      try {
        response = await this.client.beta.messages.parse({
          model: this.model,
          max_tokens: 16000,
          system: SYSTEM_PROMPT,
          messages: [{ role: 'user', content: buildUserPrompt(request) }],
          output_config: { effort: 'medium', format: betaZodOutputFormat(outputSchema) },
          // Server-side refusal fallback: if a safety classifier declines, the API retries on a fallback model.
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
        });
      } catch (error) {
        if (error instanceof Anthropic.AuthenticationError) {
          throw new GenerationError('Anthropic API key is missing or invalid', 'not_configured');
        }
        if (error instanceof Anthropic.APIError) {
          throw new GenerationError(`Anthropic API error ${error.status}`, 'provider');
        }
        throw error;
      }

      usage.inputTokens += response.usage.input_tokens;
      usage.outputTokens += response.usage.output_tokens;

      if (response.stop_reason === 'refusal')
        throw new GenerationError('The model declined', 'refused');
      const raw = response.parsed_output?.questions ?? [];
      const { valid } = validateQuestions(raw, request);
      collected.push(...valid.slice(0, request.count));
    }

    if (collected.length === 0)
      throw new GenerationError('No valid questions were generated', 'invalid_output');
    return { questions: collected, usage };
  }
}
