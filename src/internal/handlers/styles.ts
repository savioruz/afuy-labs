import type { Actions, ServerLoad } from '@sveltejs/kit';
import { countStyles, listCategories, listStyles } from '../modules/styles/repository.ts';
import { libraryInfo, syncStyles } from '../modules/styles/service.ts';
import { parseJson } from '../shared/json.ts';
import { t } from '../shared/i18n.ts';
import { respond } from './respond.ts';

export const load = (({ url }) => {
  const library = libraryInfo();
  if (library.exists && !countStyles()) syncStyles();
  const q = (url.searchParams.get('q') ?? '').trim();
  const category = url.searchParams.get('category') ?? '';
  const styles = listStyles({ q, category }).map((style) => ({ ...style, uses: parseJson<string[]>(style.uses, []), needs: parseJson<string[]>(style.needs, []) }));
  return { styles, categories: listCategories(), q, category, library, total: countStyles() };
}) satisfies ServerLoad;

export const actions = {
  sync: () =>
    respond(() => {
      const { created, updated, commit } = syncStyles();
      return { ok: t('styles.ok.sync', { created, updated, commit: commit ?? '?' }) };
    })
} satisfies Actions;
