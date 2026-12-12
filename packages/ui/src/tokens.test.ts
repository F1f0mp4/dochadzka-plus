import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { colors, radii } from './index';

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
