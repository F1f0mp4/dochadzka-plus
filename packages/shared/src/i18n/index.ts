import { DEFAULT_LOCALE, LOCALES, type Locale } from '../domain';
import { en } from './en';
import { sk, type Messages } from './sk';

export type { Messages };
export { DEFAULT_LOCALE, LOCALES, type Locale };

export const messages: Record<Locale, Messages> = { sk, en };

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

export function resolveLocale(value: unknown): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

export function getMessages(locale: Locale): Messages {
  return messages[locale];
}

/** Flattens nested messages to dot keys, e.g. "teacher.nav.today". */
export function flattenKeys(obj: object, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') out[key] = v;
    else Object.assign(out, flattenKeys(v as object, key));
  }
  return out;
}
