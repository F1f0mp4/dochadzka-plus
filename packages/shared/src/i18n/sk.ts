/**
 * Slovak (default) UI copy. ICU message syntax ({name}, plural) — used by next-intl (web)
 * and use-intl (mobile). Every key here must exist in en.ts (enforced by types + test).
 */
export const sk = {
  brand: {
    name: 'Dochádzka+',
    tagline: 'Dochádzka, ktorú si študenti zaslúžia.',
  },
  common: {
    loading: 'Načítava sa…',
    save: 'Uložiť',
    cancel: 'Zrušiť',
    continue: 'Pokračovať',
    back: 'Späť',
    logout: 'Odhlásiť sa',
    error: 'Niečo sa pokazilo. Skús to znova.',
    language: 'Jazyk',
    languages: { sk: 'Slovenčina', en: 'English' },
  },
  status: {
    present: 'Prítomnosť',
    absent: 'Absencia',
    excused: 'Ospravedlnené',
  },
  lessonType: {
    lecture: 'Prednáška',
    seminar: 'Cvičenie',
    lab: 'Laboratórium',
  },
  auth: {
    title: 'Prihlásenie',
    subtitle: 'Prihlás sa univerzitným e-mailom.',
    emailLabel: 'Univerzitný e-mail',
    emailPlaceholder: 'meno.priezvisko@student.tuke.sk',
    submit: 'Poslať prihlasovací odkaz',
    sent: 'Poslali sme ti odkaz na {email}. Otvor ho na tomto zariadení.',
    ssoButton: 'Prihlásiť cez univerzitné SSO',
    ssoUnavailable: 'Univerzitné SSO zatiaľ nie je dostupné.',
    invalidEmail: 'Zadaj platný e-mail.',
    callbackError: 'Prihlasovací odkaz je neplatný alebo vypršal.',
    teacherOnly: 'Táto aplikácia je určená pre vyučujúcich.',
    studentOnly: 'Táto aplikácia je určená pre študentov.',
    devLogin: 'Vývojové prihlásenie',
    devPassword: 'Heslo',
    devSubmit: 'Prihlásiť (len vývoj)',
  },
  onboarding: {
    title: 'Vitaj v Dochádzke+',
    nicknameLabel: 'Prezývka',
    nicknameHint: 'Na projektore sa zobrazí prezývka, nie tvoje meno.',
    isicLabel: 'Číslo ISIC (nepovinné)',
    notificationsTitle: 'Upozornenia',
    notificationsBody: 'Dáme ti vedieť, keď začne kvíz.',
    notificationsAllow: 'Povoliť upozornenia',
    notificationsLater: 'Neskôr',
  },
  teacher: {
    nav: {
      today: 'Dnes',
      lessons: 'Hodiny',
      attendance: 'Dochádzka',
      settings: 'Nastavenia',
    },
    today: {
      title: 'Dnes',
      greeting: 'Dobrý deň, {name}',
      empty: 'Dnes nemáte žiadne hodiny.',
      lessonCount: '{count, plural, one {# hodina} few {# hodiny} other {# hodín}}',
      prepare: 'Pripraviť hodinu',
      start: 'Začať hodinu',
      notReady: 'Nepripravené',
      ready: 'Pripravené',
      quizDone: 'Kvíz hotový',
      avgAttendance: 'Priemerná dochádzka',
    },
    comingSoon: 'Táto sekcia príde v ďalšej fáze.',
  },
  student: {
    tabs: {
      home: 'Domov',
      quiz: 'Kvíz',
      attendance: 'Dochádzka',
      profile: 'Profil',
    },
    home: {
      greeting: 'Ahoj, {name}',
      streak: 'Séria {count}',
      quizLive: 'Kvíz práve beží – pripoj sa',
      nextLesson: 'Ďalšia hodina',
      inMinutes: 'o {minutes} min',
      todayRest: 'Dnes ešte',
      noLessons: 'Dnes už nemáš žiadne hodiny.',
    },
    quiz: {
      join: 'Pripojiť sa ku kvízu',
      noLive: 'Momentálne nebeží žiadny kvíz.',
    },
    attendance: {
      title: 'Dochádzka',
      belowMinimum: 'Pod minimom {min} %',
    },
    profile: {
      title: 'Profil',
      nickname: 'Prezývka',
      email: 'E-mail',
      showRealName: 'Zobraziť skutočné meno na projektore',
    },
  },
  privacy: {
    projectorNames: 'Na projektore sa zobrazujú prezývky, nie mená.',
  },
} as const;

type DeepStrings<T> = { [K in keyof T]: T[K] extends string ? string : DeepStrings<T[K]> };

export type Messages = DeepStrings<typeof sk>;
