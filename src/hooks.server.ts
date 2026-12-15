import type { Handle } from '@sveltejs/kit/hooks';
import { redirect } from '@sveltejs/kit';
import { SESSION_COOKIE } from '#internal/modules/auth/model.ts';
import { sessionUser } from '#internal/modules/auth/service.ts';
import { restoreProvidersIfEmpty } from '#internal/modules/providers/backup.ts';
import { getSettings } from '#internal/modules/settings/repository.ts';
import { setServerLocale } from '#internal/shared/i18n.ts';

// A re-created database must not cost the user their providers again.
restoreProvidersIfEmpty();

export const handle: Handle = async ({ event, resolve }) => {
  const locale = getSettings().ui_language;
  setServerLocale(locale);
  event.locals.locale = locale;
  event.locals.user = sessionUser(event.cookies.get(SESSION_COOKIE));
  const path = event.url.pathname;

  if (!event.locals.user && path !== '/login' && path !== '/locale') {
    if (path.startsWith('/files/')) return new Response('Unauthorized', { status: 401 });
    redirect(303, `/login?next=${encodeURIComponent(path + event.url.search)}`);
  }
  if (event.locals.user && path === '/login') redirect(303, '/');

  const response = await resolve(event, {
    transformPageChunk: ({ html }) => html.replace('%lang%', locale)
  });
  response.headers.set('x-content-type-options', 'nosniff');
  response.headers.set('referrer-policy', 'same-origin');
  return response;
};
