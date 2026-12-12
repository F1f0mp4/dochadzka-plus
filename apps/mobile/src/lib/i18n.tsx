import AsyncStorage from '@react-native-async-storage/async-storage';
import { getMessages, resolveLocale, type Locale } from '@dochadzka/shared/i18n';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { IntlProvider } from 'use-intl';
import { useAuth } from './auth';
import { supabase } from './supabase';

const STORAGE_KEY = 'locale';

const LocaleContext = createContext<{ locale: Locale; setLocale: (l: Locale) => void }>({
  locale: 'sk',
  setLocale: () => {},
});

/** Slovak by default; follows the profile's locale once signed in, or the last local choice. */
export function I18nProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const [stored, setStored] = useState<Locale | null>(null);
  const [choice, setChoice] = useState<Locale | null>(null);
  // Explicit choice in this session > profile setting > last local choice > Slovak.
  const locale: Locale = choice ?? profile?.locale ?? stored ?? 'sk';

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((v) => v && setStored(resolveLocale(v)));
  }, []);

  const setLocale = (l: Locale) => {
    setChoice(l);
    void AsyncStorage.setItem(STORAGE_KEY, l);
    if (profile) void supabase.from('profiles').update({ locale: l }).eq('id', profile.id);
  };

  return (
    <LocaleContext.Provider value={{ locale, setLocale }}>
      <IntlProvider locale={locale} messages={getMessages(locale)} timeZone="Europe/Bratislava">
        {children}
      </IntlProvider>
    </LocaleContext.Provider>
  );
}

export const useLocaleSetting = () => useContext(LocaleContext);
