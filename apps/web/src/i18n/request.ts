import { getMessages, resolveLocale } from '@dochadzka/shared/i18n';
import { cookies } from 'next/headers';
import { getRequestConfig } from 'next-intl/server';

export const LOCALE_COOKIE = 'locale';

// No locale in the URL: Slovak by default, English via the language switch (cookie).
export default getRequestConfig(async () => {
  const locale = resolveLocale((await cookies()).get(LOCALE_COOKIE)?.value);
  return {
    locale,
    messages: getMessages(locale),
    timeZone: 'Europe/Bratislava',
  };
});
