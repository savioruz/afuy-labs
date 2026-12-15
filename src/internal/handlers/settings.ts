import { redirect, type Actions, type ServerLoad } from '@sveltejs/kit';
import { cleanupWorkspaces } from '../modules/jobs/service.ts';
import { parsePresetForm } from '../modules/presets/dto.ts';
import { listPresets, savePresetFormat } from '../modules/presets/repository.ts';
import { backupInfo, importProviders, saveProviderBackup } from '../modules/providers/backup.ts';
import { listProviders, listRoutes } from '../modules/providers/repository.ts';
import { addProvider, removeProvider, saveRoutes, saveSecret, testProvider, updateProvider } from '../modules/providers/service.ts';
import { getSettings } from '../modules/settings/repository.ts';
import { updateStudioSettings } from '../modules/settings/service.ts';
import { backupDatabase, listBackups, storageReport } from '../modules/storage/service.ts';
import { libraryInfo } from '../modules/styles/service.ts';
import { preflight } from '../modules/toolchain/service.ts';
import { respond } from './respond.ts';

const SECTIONS = ['providers', 'routes', 'presets', 'studio', 'runtime', 'storage'];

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
    storage: storageReport()
  };
}) satisfies ServerLoad;

export const actions = {
  addProvider: ({ request }) =>
    respond(async () => ({ ok: `Provider ditambahkan (#${addProvider(await request.formData())}). Simpan API key-nya di bawah.` })),

  updateProvider: ({ request }) =>
    respond(async () => {
      const form = await request.formData();
      updateProvider(Number(form.get('id')), form);
      return { ok: 'Provider diperbarui.' };
    }),

  saveKey: ({ request }) =>
    respond(async () => {
      const form = await request.formData();
      const id = Number(form.get('id'));
      saveSecret(id, String(form.get('secret') ?? ''));
      return { ok: `API key disimpan terenkripsi untuk provider #${id}. Hanya 4 karakter terakhir yang ditampilkan.` };
    }),

  testProvider: ({ request }) =>
    respond(async () => {
      const id = Number((await request.formData()).get('id'));
      return { test: { id, ...(await testProvider(id)) } };
    }),

  deleteProvider: ({ request }) =>
    respond(async () => {
      const form = await request.formData();
      return { ok: `Provider “${removeProvider(Number(form.get('id'))).label}” dihapus.` };
    }),

  saveRoutes: ({ request }) =>
    respond(async () => {
      saveRoutes(await request.formData());
      return { ok: 'Route tugas disimpan.' };
    }),

  importProviders: ({ request }) =>
    respond(async () => {
      const form = await request.formData();
      const file = form.get('file');
      if (!(file instanceof File) || !file.size) throw new Error('Pilih berkas JSON providers.');
      const { providers, keys, skippedKeys, routes } = importProviders(await file.text(), { replace: form.get('replace') === 'on' });
      saveProviderBackup();
      const skipped = skippedKeys ? ` · ${skippedKeys} key dilewati karena kunci enkripsi berbeda` : '';
      return { ok: `${providers} provider, ${keys} key, ${routes} route dimuat${skipped}` };
    }),

  savePreset: ({ request }) =>
    respond(async () => {
      savePresetFormat(parsePresetForm(await request.formData()));
      return { ok: 'Preset diperbarui.' };
    }),

  saveStudio: ({ request }) =>
    respond(async () => {
      updateStudioSettings(await request.formData());
      return { ok: 'Pengaturan studio disimpan.' };
    }),

  backupDb: () =>
    respond(() => {
      const { name, bytes } = backupDatabase();
      return { ok: `Backup dibuat: backups/${name} (${Math.round(bytes / 1024)} KB).` };
    }),

  cleanupJobs: () => respond(() => ({ ok: `${cleanupWorkspaces()} folder kerja job lama dibersihkan. Database dan video final tidak dihapus.` }))
} satisfies Actions;
