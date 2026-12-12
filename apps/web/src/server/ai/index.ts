import 'server-only';
import { ClaudeQuestionGenerator } from './claude';
import { GeminiQuestionGenerator } from './gemini';
import { MockQuestionGenerator } from './mock';
import { GenerationError, type QuestionGenerator } from './types';

export * from './types';

/**
 * AI_PROVIDER=gemini (default) → Google Gemini (GEMINI_API_KEY, model GEMINI_MODEL);
 * claude → Anthropic (ANTHROPIC_API_KEY, model ANTHROPIC_MODEL); mock → offline generator.
 */
export function getQuestionGenerator(
  env: Record<string, string | undefined> = process.env,
): QuestionGenerator {
  const provider = env.AI_PROVIDER || 'gemini';
  if (provider === 'mock') return new MockQuestionGenerator();
  if (provider === 'claude') return new ClaudeQuestionGenerator({ model: env.ANTHROPIC_MODEL });
  if (provider === 'gemini') {
    if (!env.GEMINI_API_KEY)
      throw new GenerationError('GEMINI_API_KEY is not set', 'not_configured');
    return new GeminiQuestionGenerator(env.GEMINI_API_KEY, env.GEMINI_MODEL);
  }
  throw new GenerationError(`unknown AI_PROVIDER "${provider}"`, 'not_configured');
}
