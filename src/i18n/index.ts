import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import enAdmin from './locales/en/admin.json';
import enAuth from './locales/en/auth.json';
import enBooking from './locales/en/booking.json';
import enCommon from './locales/en/common.json';
import enFlight from './locales/en/flight.json';
import enMember from './locales/en/member.json';
import enMmb from './locales/en/mmb.json';
import viAdmin from './locales/vi/admin.json';
import viAuth from './locales/vi/auth.json';
import viBooking from './locales/vi/booking.json';
import viCommon from './locales/vi/common.json';
import viFlight from './locales/vi/flight.json';
import viMember from './locales/vi/member.json';
import viMmb from './locales/vi/mmb.json';

export const LANGUAGE_STORAGE_KEY = 'fbs-language';
export type SupportedLanguage = 'vi' | 'en';

export const I18N_NAMESPACES = [
  'common',
  'auth',
  'flight',
  'booking',
  'mmb',
  'member',
  'admin',
] as const;

export const resources = {
  vi: {
    common: viCommon,
    auth: viAuth,
    flight: viFlight,
    booking: viBooking,
    mmb: viMmb,
    member: viMember,
    admin: viAdmin,
  },
  en: {
    common: enCommon,
    auth: enAuth,
    flight: enFlight,
    booking: enBooking,
    mmb: enMmb,
    member: enMember,
    admin: enAdmin,
  },
} as const;

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common';
    resources: (typeof resources)['vi'];
  }
}

export function getInitialLanguage(): SupportedLanguage {
  if (typeof window === 'undefined') {
    return 'vi';
  }
  try {
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (stored === 'vi' || stored === 'en') {
      return stored;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return 'vi';
}

const initialLanguage = getInitialLanguage();

void i18n.use(initReactI18next).init({
  resources,
  ns: I18N_NAMESPACES,
  defaultNS: 'common',
  lng: initialLanguage,
  fallbackLng: 'vi',
  supportedLngs: ['vi', 'en'],
  interpolation: {
    escapeValue: false,
  },
});

if (typeof document !== 'undefined') {
  document.documentElement.lang = initialLanguage;
}

i18n.on('languageChanged', (lng: string) => {
  if (lng === 'vi' || lng === 'en') {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lng);
      } catch {
        // Ignore storage access errors
      }
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lng;
    }
  }
});

export default i18n;
