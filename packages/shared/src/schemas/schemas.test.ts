import { describe, expect, it } from 'vitest';
import { generatedQuestionsSchema, pilotRequestSchema, parseJoinCode, remainingMs } from './index';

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

describe('remainingMs', () => {
  it('corrects for a device clock that is ahead of the server', () => {
    // Server says 10:00:00, device read it at 10:00:05 (5 s ahead); deadline 10:00:30.
    const server = '2026-12-12T10:00:00.000Z';
    const received = Date.parse('2026-12-12T10:00:05.000Z');
    expect(remainingMs('2026-12-12T10:00:30.000Z', server, received, received + 10_000)).toBe(
      20_000,
    );
  });
  it('is zero without a deadline or after it', () => {
    expect(remainingMs(null, '2026-12-12T10:00:00Z', 0, 0)).toBe(0);
    expect(remainingMs('2026-12-12T09:00:00Z', '2026-12-12T10:00:00Z', 0, 0)).toBe(0);
  });
});

describe('parseJoinCode', () => {
  it('accepts typed codes with spaces', () => {
    expect(parseJoinCode('482 913')).toBe('482913');
    expect(parseJoinCode('482913')).toBe('482913');
  });
  it('reads the projector deep link', () => {
    expect(parseJoinCode('dochadzka://join?code=482913')).toBe('482913');
  });
  it('rejects anything else', () => {
    expect(parseJoinCode('48291')).toBeNull();
    expect(parseJoinCode('4829135')).toBeNull();
    expect(parseJoinCode('https://evil.example/123456')).toBeNull();
    expect(parseJoinCode('dochadzka://join?code=1234567')).toBeNull();
    expect(parseJoinCode('abc123')).toBeNull();
  });
});
