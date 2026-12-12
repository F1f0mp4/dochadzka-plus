import { describe, expect, it } from 'vitest';
import { flattenKeys, messages, resolveLocale } from './index';

const sk = flattenKeys(messages.sk);
const en = flattenKeys(messages.en);

/** Top-level ICU argument names, e.g. "{count, plural, ...}" → count. */
const args = (s: string) => [...s.matchAll(/\{\s*([a-zA-Z_]\w*)\s*[,}]/g)].map((m) => m[1]).sort();

describe('i18n catalogues', () => {
  it('sk and en have the same keys', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(sk).sort());
  });

  it('no message is empty', () => {
    for (const [k, v] of [...Object.entries(sk), ...Object.entries(en)]) {
      expect(v.trim(), k).not.toBe('');
    }
  });

  it('placeholders match between locales', () => {
    for (const key of Object.keys(sk)) {
      expect(args(en[key] ?? ''), key).toEqual(args(sk[key] ?? ''));
    }
  });

  it('falls back to Slovak', () => {
    expect(resolveLocale('de')).toBe('sk');
    expect(resolveLocale('en')).toBe('en');
  });
});
