import { redirect, type RequestHandler } from '@sveltejs/kit';
import { isLocale } from '#lib/i18n/locales.ts';
import { getSettings, saveSettings } from '../modules/settings/repository.ts';
import { setServerLocale } from '../shared/i18n.ts';

/** Quick language switch from the sidebar and the login card. */
export const POST: RequestHandler = async ({ request }) => {
  const form = await request.formData();
  const locale = String(form.get('locale') ?? '');
  const next = String(form.get('next') ?? '/');
  if (isLocale(locale)) {
    saveSettings({ ...getSettings(), ui_language: locale });
    setServerLocale(locale);
  }
  redirect(303, next.startsWith('/') && !/^\/[/\\]/.test(next) ? next : '/');
};
