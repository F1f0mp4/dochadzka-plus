import { generatedQuestionSchema } from '@dochadzka/shared/schemas';
import { describe, expect, it } from 'vitest';
import { MockQuestionGenerator } from './mock';
import { buildUserPrompt, materialSize } from './prompt';
import type { GenerationInput } from './types';
import { validateQuestions } from './validate';

const input: GenerationInput = {
  lessonTitle: 'Prednáška 7 – Informované prehľadávanie',
  subjectName: 'Umelá inteligencia',
  slides: [
    { ref: '1', text: 'Informované prehľadávanie' },
    { ref: '2', text: 'Heuristická funkcia h(n)' },
    { ref: '3', text: 'Algoritmus A*' },
    { ref: '4', text: 'Prípustnosť a konzistencia' },
    { ref: '5', text: '' },
  ],
  transcript: [{ ref: '34:10', text: 'A* je optimálny s prípustnou heuristikou.' }],
  count: 4,
  types: ['single', 'true_false'],
  avoid: [],
};

const good = {
  type: 'single',
  text: 'Kedy je heuristika prípustná?',
  options: ['Nikdy nenadhodnotí cenu', 'Je vždy presná', 'Počíta sa rýchlo', 'Ignoruje cenu'],
  correct_index: 0,
  source: 'slide',
  source_ref: '4',
  difficulty: 'medium',
};

describe('prompt', () => {
  it('includes numbered slides, transcript and request, skipping empty slides', () => {
    const p = buildUserPrompt(input);
    expect(p).toContain('<slide number="3">\nAlgoritmus A*\n</slide>');
    expect(p).not.toContain('<slide number="5">');
    expect(p).toContain('<segment time="34:10">');
    expect(p).toContain('Write 4 questions.');
  });

  it('lists questions to avoid when regenerating', () => {
    const p = buildUserPrompt({ ...input, count: 1, avoid: ['Čo je A*?'] });
    expect(p).toContain('- Čo je A*?');
    expect(p).toContain('Write 1 question.');
  });

  it('respects a single allowed type', () => {
    expect(buildUserPrompt({ ...input, types: ['true_false'] })).toContain(
      'Use only "true_false" questions.',
    );
  });

  it('measures material size', () => {
    expect(materialSize(input)).toBeGreaterThan(50);
  });
});

describe('validateQuestions', () => {
  it('keeps valid questions and normalises "Snímka 4" refs', () => {
    const { valid } = validateQuestions([{ ...good, source_ref: 'Snímka 4' }], input);
    expect(valid).toHaveLength(1);
    expect(valid[0]!.source_ref).toBe('4');
  });

  it('drops questions citing material that was not sent', () => {
    const { valid, rejected } = validateQuestions(
      [
        { ...good, source_ref: '99' },
        { ...good, source: 'recording', source_ref: '01:00' },
      ],
      input,
    );
    expect(valid).toHaveLength(0);
    expect(rejected).toBe(2);
  });

  it('accepts recording refs that exist', () => {
    expect(
      validateQuestions([{ ...good, source: 'recording', source_ref: '34:10' }], input).valid,
    ).toHaveLength(1);
  });

  it('drops wrong shapes, disallowed types and duplicates', () => {
    const { valid } = validateQuestions(
      [
        { ...good, options: ['A', 'B'] },
        { ...good, correct_index: 7 },
        good,
        { ...good, text: 'Kedy je heuristika prípustná??' },
        'garbage',
      ],
      input,
    );
    expect(valid).toHaveLength(1);
    expect(validateQuestions([good], { ...input, types: ['true_false'] }).valid).toHaveLength(0);
    expect(validateQuestions([good], { ...input, avoid: [good.text] }).valid).toHaveLength(0);
  });
});

describe('mock generator', () => {
  it('produces the requested number of valid questions', async () => {
    const { questions } = await new MockQuestionGenerator().generate(input);
    expect(questions).toHaveLength(4);
    for (const q of questions) expect(generatedQuestionSchema.safeParse(q).success).toBe(true);
    expect(validateQuestions(questions, input).valid).toHaveLength(4);
  });
});

describe('MockQuestionGenerator with a recording only', () => {
  it('creates questions that cite the recording time', async () => {
    const { questions } = await new MockQuestionGenerator().generate({
      ...input,
      slides: [],
      transcript: [
        { ref: '0:12', text: 'Dnes preberieme informované prehľadávanie.' },
        { ref: '3:40', text: 'Heuristika odhaduje cenu do cieľa.' },
        { ref: '7:05', text: 'A* kombinuje cenu cesty a heuristiku.' },
        { ref: '9:30', text: 'Prípustná heuristika nikdy nenadhodnotí.' },
      ],
      count: 3,
    });
    expect(questions).toHaveLength(3);
    for (const q of questions) {
      expect(q.source).toBe('recording');
      expect(q.source_ref).toMatch(/^\d+:\d{2}$/);
      expect(generatedQuestionSchema.safeParse(q).success).toBe(true);
    }
  });
});
