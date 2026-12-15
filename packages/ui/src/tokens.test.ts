import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { answerColors, colors, contrastRatio, onAnswerColors, radii } from './index';

const css = readFileSync(fileURLToPath(new URL('./theme.css', import.meta.url)), 'utf8');
// Compare case-insensitively: formatters may lowercase hex colours.
const cssLower = css.toLowerCase();

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

describe('theme.css mirrors the TS tokens', () => {
  it.each(Object.entries(colors))('color %s', (name, value) => {
    expect(cssLower).toContain(`--color-${kebab(name)}: ${value.toLowerCase()};`);
  });

  it.each(Object.entries(radii).filter(([k]) => k !== 'pill'))('radius %s', (name, value) => {
    expect(css).toContain(`--radius-${kebab(name)}: ${value}px;`);
  });
});

describe('contrast', () => {
  it('answer buttons meet WCAG AA large-text contrast', () => {
    answerColors.forEach((bg, i) => {
      expect(contrastRatio(bg, onAnswerColors[i]!)).toBeGreaterThanOrEqual(3);
    });
  });
  it('core text pairs meet WCAG AA', () => {
    expect(contrastRatio(colors.text, colors.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.onNight, colors.night)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.onAmber, colors.amber)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.onLime, colors.lime)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.textSecondary, colors.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.textSecondary, colors.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.onPrimary, colors.primary)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.success, colors.successSoft)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.danger, colors.dangerSoft)).toBeGreaterThanOrEqual(4.5);
  });
});
