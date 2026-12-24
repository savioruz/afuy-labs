import { redirect, type Actions, type ServerLoad } from '@sveltejs/kit';
import { cleanupWorkspaces } from '../modules/jobs/service.ts';
import { listNiches } from '../modules/niches/repository.ts';
import { fetchTrending, lastTrendFetch, monthCredits } from '../modules/trending/service.ts';
import { parsePresetForm } from '../modules/presets/dto.ts';
import { listPresets, savePresetFormat } from '../modules/presets/repository.ts';
import { backupInfo, importProviders, saveProviderBackup } from '../modules/providers/backup.ts';
import { listProviders, listRoutes } from '../modules/providers/repository.ts';
import { addProvider, removeProvider, saveRoutes, saveSecret, testProvider, updateProvider } from '../modules/providers/service.ts';
import { getSettings } from '../modules/settings/repository.ts';
import { updateStudioSettings, updateTrendingSettings } from '../modules/settings/service.ts';
import { backupDatabase, listBackups, storageReport } from '../modules/storage/service.ts';
import { libraryInfo } from '../modules/styles/service.ts';
import { preflight } from '../modules/toolchain/service.ts';
import { AppError } from '../shared/errors.ts';
import { t } from '../shared/i18n.ts';
import { respond } from './respond.ts';

const SECTIONS = ['providers', 'routes', 'presets', 'studio', 'trending', 'runtime', 'storage'];

export const load = (({ params }) => {
  const section = params.section ?? 'providers';
  if (!SECTIONS.includes(section)) redirect(303, '/settings/providers');
  return {
    section,
    backups: listBackups(),
    providerBackup: backupInfo(),
    providers: listProviders(),
    routes: listRoutes(),
    presets: listPresets(),
    settings: getSettings(),
    check: preflight(),
    library: libraryInfo(),
    storage: storageReport(),
    channels: listNiches(),
    trendUsage: monthCredits(),
    lastTrendFetch: lastTrendFetch() ?? null
  };
}) satisfies ServerLoad;

export const actions = {
  addProvider: ({ request }) => respond(async () => ({ ok: t('settings.ok.addProvider', { id: addProvider(await request.formData()) }) })),

  updateProvider: ({ request }) =>
    respond(async () => {
      const form = await request.formData();
      updateProvider(Number(form.get('id')), form);
      return { ok: t('settings.ok.updateProvider') };
    }),

  saveKey: ({ request }) =>
    respond(async () => {
      const form = await request.formData();
      const id = Number(form.get('id'));
      saveSecret(id, String(form.get('secret') ?? ''));
      return { ok: t('settings.ok.saveKey', { id }) };
    }),

  testProvider: ({ request }) =>
    respond(async () => {
      const id = Number((await request.formData()).get('id'));
      return { test: { id, ...(await testProvider(id)) } };
    }),

  deleteProvider: ({ request }) =>
    respond(async () => {
      const form = await request.formData();
      return { ok: t('settings.ok.deleteProvider', { label: removeProvider(Number(form.get('id'))).label }) };
    }),

  saveRoutes: ({ request }) =>
    respond(async () => {
      saveRoutes(await request.formData());
      return { ok: t('settings.ok.saveRoutes') };
    }),

  importProviders: ({ request }) =>
    respond(async () => {
      const form = await request.formData();
      const file = form.get('file');
      if (!(file instanceof File) || !file.size) throw new AppError('errors.provider.importFile');
      const { providers, keys, skippedKeys, routes } = importProviders(await file.text(), { replace: form.get('replace') === 'on' });
      saveProviderBackup();
      const skipped = skippedKeys ? t('settings.ok.importSkipped', { n: skippedKeys }) : '';
      return { ok: t('settings.ok.importProviders', { providers, keys, routes, skipped }) };
    }),

  savePreset: ({ request }) =>
    respond(async () => {
      savePresetFormat(parsePresetForm(await request.formData()));
      return { ok: t('settings.ok.savePreset') };
    }),

  saveTrending: ({ request }) =>
    respond(async () => {
      updateTrendingSettings(await request.formData());
      return { ok: t('settings.ok.saveTrending') };
    }),

  fetchTrending: () =>
    respond(async () => {
      const summary = await fetchTrending({ force: true });
      if (summary.skipped === 'running') return { ok: t('settings.trending.alreadyRunning') };
      const notes = summary.notes.length ? ` ${summary.notes.slice(0, 3).join(' · ')}` : '';
      return {
        ok:
          t('settings.trending.fetched', {
            queries: summary.queries,
            items: summary.items,
            credits: summary.credits,
            classified: summary.classified
          }) + notes
      };
    }),

  saveStudio: ({ request }) =>
    respond(async () => {
      updateStudioSettings(await request.formData());
      return { ok: t('settings.ok.saveStudio') };
    }),

  backupDb: () =>
    respond(() => {
      const { name, bytes } = backupDatabase();
      return { ok: t('settings.ok.backupDb', { name, kb: Math.round(bytes / 1024) }) };
    }),

  cleanupJobs: () => respond(() => ({ ok: t('settings.ok.cleanupJobs', { n: cleanupWorkspaces() }) }))
} satisfies Actions;
