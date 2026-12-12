import type { Locale, Messages } from '@dochadzka/shared/i18n';

// Type-safe translation keys: t('teacher.nav.today') is checked at compile time.
declare module 'next-intl' {
  interface AppConfig {
    Locale: Locale;
    Messages: Messages;
  }
}
