import { redirect, type Actions, type ServerLoad } from '@sveltejs/kit';
import { countBundledStyles, countStyles, listCategories, listStyles } from '../modules/styles/repository.ts';
import { createCustomStyle, ensureEverydayToonExample, libraryInfo, syncStyles } from '../modules/styles/service.ts';
import { parseJson } from '../shared/json.ts';
import { t } from '../shared/i18n.ts';
import { respond } from './respond.ts';

export const load = (({ url }) => {
  const library = libraryInfo();
  if (library.exists && !countBundledStyles()) syncStyles();
  ensureEverydayToonExample();
  const q = (url.searchParams.get('q') ?? '').trim();
  const category = url.searchParams.get('category') ?? '';
  const styles = listStyles({ q, category }).map((style) => ({
    ...style,
    uses: parseJson<string[]>(style.uses, []),
    needs: parseJson<string[]>(style.needs, [])
  }));
  return { styles, categories: listCategories(), q, category, library, total: countStyles() };
}) satisfies ServerLoad;

export const actions = {
  create: ({ request }) =>
    respond(async () => {
      const id = createCustomStyle(await request.formData());
      redirect(303, `/styles/${id}`);
    }),

  sync: () =>
    respond(() => {
      const { created, updated, commit } = syncStyles();
      return { ok: t('styles.ok.sync', { created, updated, commit: commit ?? '?' }) };
    })
} satisfies Actions;
