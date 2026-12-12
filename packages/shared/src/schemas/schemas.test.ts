import { describe, expect, it } from 'vitest';
import { generatedQuestionsSchema, pilotRequestSchema } from './index';

const valid = {
  type: 'single',
  text: 'Ktorá heuristika je prípustná pre A*?',
  options: [
    'Manhattanská vzdialenosť',
    'Náhodné číslo',
    'Dvojnásobok skutočnej ceny',
    'Nula mínus 1',
  ],
  correct_index: 0,
  source: 'slide',
  source_ref: '12',
  difficulty: 'easy',
};

describe('generated questions contract', () => {
  it('accepts a valid payload', () => {
    expect(generatedQuestionsSchema.safeParse({ questions: [valid] }).success).toBe(true);
  });

  it('rejects wrong option count for type', () => {
    const r = generatedQuestionsSchema.safeParse({
      questions: [{ ...valid, type: 'true_false' }],
    });
    expect(r.success).toBe(false);
  });

  it('rejects out-of-range correct_index', () => {
    const r = generatedQuestionsSchema.safeParse({
      questions: [{ ...valid, type: 'true_false', options: ['Áno', 'Nie'], correct_index: 2 }],
    });
    expect(r.success).toBe(false);
  });

  it('rejects duplicate options and manual source', () => {
    expect(
      generatedQuestionsSchema.safeParse({
        questions: [{ ...valid, options: ['A', 'a', 'B', 'C'] }],
      }).success,
    ).toBe(false);
    expect(
      generatedQuestionsSchema.safeParse({ questions: [{ ...valid, source: 'manual' }] }).success,
    ).toBe(false);
  });
});

describe('pilot request', () => {
  it('validates email and defaults message', () => {
    const r = pilotRequestSchema.parse({
      name: 'Jana',
      faculty: 'FEI TUKE',
      email: 'jana@tuke.sk',
    });
    expect(r.message).toBe('');
    expect(pilotRequestSchema.safeParse({ name: 'J', faculty: 'F', email: 'x' }).success).toBe(
      false,
    );
  });
});
