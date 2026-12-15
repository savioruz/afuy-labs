// Flat message catalogues. `id.ts` is the source of truth for the key type; `en.ts` must
// define every key, so a missing translation fails the type check instead of the page.
import { DEFAULT_LOCALE, type Locale } from './locales.ts';
import id from './messages/id.ts';
import en from './messages/en.ts';

export type MessageKey = keyof typeof id;
export type MessageParams = Record<string, string | number>;
export type Translate = (key: MessageKey, params?: MessageParams) => string;

const CATALOGS: Record<Locale, Record<MessageKey, string>> = { id, en };

export function translate(locale: Locale, key: MessageKey, params?: MessageParams): string {
  let text = CATALOGS[locale]?.[key] ?? CATALOGS[DEFAULT_LOCALE][key] ?? key;
  if (params) {
    for (const [name, value] of Object.entries(params)) text = text.replaceAll(`{${name}}`, String(value));
  }
  return text;
}

export function translator(locale: Locale): Translate {
  return (key, params) => translate(locale, key, params);
}

/** Locale-aware formatters shared by pages. */
export function intlLocale(locale: Locale): string {
  return locale === 'en' ? 'en-US' : 'id-ID';
}

export { LOCALES, DEFAULT_LOCALE, isLocale, asLocale, type Locale } from './locales.ts';
