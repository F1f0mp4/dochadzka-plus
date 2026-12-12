import 'server-only';
import { z } from 'zod';
import { buildUserPrompt, materialSize, MAX_MATERIAL_CHARS, SYSTEM_PROMPT } from './prompt';
import {
  GenerationError,
  type GenerationInput,
  type GenerationResult,
  type QuestionGenerator,
} from './types';
import { validateQuestions } from './validate';

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const MAX_ATTEMPTS = 2;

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

/** The same shape in Gemini's responseSchema format (an OpenAPI subset). */
const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    questions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          type: { type: 'STRING', enum: ['single', 'true_false'] },
          text: { type: 'STRING' },
          options: { type: 'ARRAY', items: { type: 'STRING' } },
          correct_index: { type: 'INTEGER' },
          source: { type: 'STRING', enum: ['slide', 'recording'] },
          source_ref: { type: 'STRING' },
          difficulty: { type: 'STRING', enum: ['easy', 'medium', 'hard'] },
        },
        required: [
          'type',
          'text',
          'options',
          'correct_index',
          'source',
          'source_ref',
          'difficulty',
        ],
        propertyOrdering: [
          'type',
          'text',
          'options',
          'correct_index',
          'source',
          'source_ref',
          'difficulty',
        ],
      },
    },
  },
  required: ['questions'],
};

type GeminiResponse = {
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
  };
};

/**
 * Question generation with Google Gemini (AI_PROVIDER=gemini, the default). Same prompt, validation
 * and retry rules as the Claude generator. Note: on Gemini's unpaid quota Google may use submitted
 * content (slide text, transcript) to improve its products.
 */
export class GeminiQuestionGenerator implements QuestionGenerator {
  private readonly model: string;

  constructor(
    private readonly apiKey: string,
    model?: string,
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
      const body = await this.call(buildUserPrompt(request));
      usage.inputTokens += body.usageMetadata?.promptTokenCount ?? 0;
      usage.outputTokens +=
        (body.usageMetadata?.candidatesTokenCount ?? 0) +
        (body.usageMetadata?.thoughtsTokenCount ?? 0);

      const candidate = body.candidates?.[0];
      if (body.promptFeedback?.blockReason || candidate?.finishReason === 'SAFETY') {
        throw new GenerationError('The model declined', 'refused');
      }
      const text = candidate?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
      let parsed: z.infer<typeof outputSchema> | null = null;
      try {
        const result = outputSchema.safeParse(JSON.parse(text));
        if (result.success) parsed = result.data;
      } catch {
        // Invalid JSON: the next attempt asks again.
      }
      if (!parsed) continue;
      const { valid } = validateQuestions(parsed.questions, request);
      collected.push(...valid.slice(0, request.count));
    }

    if (collected.length === 0)
      throw new GenerationError('No valid questions were generated', 'invalid_output');
    return { questions: collected, usage };
  }

  private async call(userPrompt: string): Promise<GeminiResponse> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: RESPONSE_SCHEMA,
            maxOutputTokens: 16000,
          },
        }),
      });
    } catch (e) {
      throw new GenerationError(`Gemini request failed: ${String(e)}`, 'provider');
    }
    if (!res.ok) {
      const detail = await res.text();
      if (
        res.status === 401 ||
        res.status === 403 ||
        /API_KEY_INVALID|API key not valid/i.test(detail)
      ) {
        throw new GenerationError('Gemini API key is missing or invalid', 'not_configured');
      }
      throw new GenerationError(`Gemini API error ${res.status}`, 'provider');
    }
    return (await res.json()) as GeminiResponse;
  }
}
