import type { Locale, Messages } from '@dochadzka/shared/i18n';

// Type-safe keys: useTranslations('student.tabs')('home') is checked at compile time.
declare module 'use-intl' {
  interface AppConfig {
    Locale: Locale;
    Messages: Messages;
  }
}
