import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './locales/en.json'
import nlBE from './locales/nl-BE.json'

export const supportedLanguages = ['en', 'nl-BE'] as const
export type SupportedLanguage = (typeof supportedLanguages)[number]

const translations = {
  en: { translation: en },
  'nl-BE': { translation: nlBE },
}

/** The language last chosen on this device (INC-57); the account's choice replaces it after login. */
export const LANGUAGE_STORAGE_KEY = 'clubconnect_language'

function storedLanguage(): SupportedLanguage {
  try {
    const value = localStorage.getItem(LANGUAGE_STORAGE_KEY)
    return (supportedLanguages as readonly string[]).includes(value ?? '') ? (value as SupportedLanguage) : 'en'
  } catch {
    return 'en'
  }
}

/** Keeps <html lang> right for screen readers, and remembers the choice on this device. */
function onLanguageChanged(language: string) {
  document.documentElement.lang = language
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language)
  } catch {
    // Storage can be unavailable (private mode); the language still applies for this visit.
  }
}

if (!i18n.isInitialized) {
  i18n.on('languageChanged', onLanguageChanged)
  await i18n.use(initReactI18next).init({
    resources: translations,
    lng: storedLanguage(),
    fallbackLng: 'en',
    supportedLngs: supportedLanguages,
    interpolation: { escapeValue: false },
  })
}

export default i18n
