import 'server-only';
import { ClaudeQuestionGenerator } from './claude';
import { MockQuestionGenerator } from './mock';
import type { QuestionGenerator } from './types';

export * from './types';

/** AI_PROVIDER=mock → offline generator; anything else → Claude (model from ANTHROPIC_MODEL). */
export function getQuestionGenerator(): QuestionGenerator {
  if (process.env.AI_PROVIDER === 'mock') return new MockQuestionGenerator();
  return new ClaudeQuestionGenerator({ model: process.env.ANTHROPIC_MODEL });
}
