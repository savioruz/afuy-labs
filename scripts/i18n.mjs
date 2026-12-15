// CLI messages use the studio catalogues. Pick a language with STUDIO_LOCALE=en|id (default id).
import { translate } from '../src/lib/i18n/index.ts';
import { asLocale } from '../src/lib/i18n/locales.ts';

const locale = asLocale(process.env.STUDIO_LOCALE);
export const t = (key, params) => translate(locale, key, params);
