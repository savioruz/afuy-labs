import { getContext, setContext } from 'svelte';
import type { Locale } from './locales.ts';
import type { Translate } from './index.ts';

export interface I18nContext {
  t: Translate;
  locale: Locale;
}

const I18N = Symbol('i18n');

export function provideI18n(value: I18nContext) {
  setContext(I18N, value);
}

export function useT(): Translate {
  return getContext<I18nContext>(I18N).t;
}

export function useLocale(): Locale {
  return getContext<I18nContext>(I18N).locale;
}
