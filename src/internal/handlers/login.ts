import { fail, redirect, type Actions, type ServerLoad } from '@sveltejs/kit';
import { assertNewAccount, parseCredentials } from '../modules/auth/dto.ts';
import { SESSION_COOKIE } from '../modules/auth/model.ts';
import { countUsers } from '../modules/auth/repository.ts';
import { login, register } from '../modules/auth/service.ts';
import { messageOf } from '../shared/errors.ts';
import { t } from '../shared/i18n.ts';

/** Slows down password guessing. */
const LOGIN_DELAY_MS = 300;

/** Only paths on this site, so the login page cannot redirect somewhere else. */
function safeNext(url: URL): string {
  const next = url.searchParams.get('next');
  return next?.startsWith('/') && !/^\/[/\\]/.test(next) ? next : '/';
}

export const load = (({ url }) => ({ setup: countUsers() === 0, next: safeNext(url) })) satisfies ServerLoad;

export const actions = {
  default: async ({ request, cookies, url }) => {
    const form = await request.formData();
    const credentials = parseCredentials(form);
    const { username } = credentials;
    let session;
    if (countUsers() === 0) {
      try {
        assertNewAccount(credentials, String(form.get('confirm') ?? ''));
        session = register(credentials);
      } catch (error) {
        return fail(400, { error: messageOf(error), username });
      }
    } else {
      await new Promise((resolve) => setTimeout(resolve, LOGIN_DELAY_MS));
      session = login(credentials);
    }
    if (!session) return fail(400, { error: t('errors.auth.invalid'), username });
    cookies.set(SESSION_COOKIE, session.token, { path: '/', httpOnly: true, sameSite: 'lax', expires: session.expires });
    redirect(303, safeNext(url));
  }
} satisfies Actions;
