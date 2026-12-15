// Server-side current locale. Single-user local studio: one process-wide value, refreshed
// by hooks on every request and by the worker at the start of each job.
import { translate, type MessageKey, type MessageParams, type Translate } from '#lib/i18n/index.ts';
import { asLocale, DEFAULT_LOCALE, type Locale } from '#lib/i18n/locales.ts';

const holder = globalThis as typeof globalThis & { __webkitLocale?: Locale };

export function serverLocale(): Locale {
  return holder.__webkitLocale ?? DEFAULT_LOCALE;
}

export function setServerLocale(value: unknown) {
  holder.__webkitLocale = asLocale(value);
}

export function t(key: MessageKey, params?: MessageParams): string {
  return translate(serverLocale(), key, params);
}

export function serverTranslator(): Translate {
  return (key, params) => translate(serverLocale(), key, params);
}
