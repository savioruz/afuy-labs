import { fail, isRedirect, type ActionFailure } from '@sveltejs/kit';
import { messageOf } from '../shared/errors.ts';

/** Run a form action; what a service throws becomes the form's error message. */
export async function respond<T>(action: () => T | Promise<T>): Promise<T | ActionFailure<{ error: string }>> {
  try {
    return await action();
  } catch (error) {
    if (isRedirect(error)) throw error;
    return fail(400, { error: messageOf(error) });
  }
}
