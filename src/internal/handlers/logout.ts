import { redirect, type RequestHandler } from '@sveltejs/kit';
import { SESSION_COOKIE } from '../modules/auth/model.ts';
import { deleteSession } from '../modules/auth/repository.ts';

export const POST: RequestHandler = ({ cookies }) => {
  const token = cookies.get(SESSION_COOKIE);
  if (token) deleteSession(token);
  cookies.delete(SESSION_COOKIE, { path: '/' });
  redirect(303, '/login');
};
