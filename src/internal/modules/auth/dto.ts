import { AppError } from '../../shared/errors.ts';

export interface Credentials {
  username: string;
  password: string;
}

export function parseCredentials(form: FormData): Credentials {
  return { username: String(form.get('username') ?? '').trim(), password: String(form.get('password') ?? '') };
}

/** First-run account form: the same credentials plus the rules a new password must meet. */
export function assertNewAccount({ username, password }: Credentials, confirmation: string) {
  if (username.length < 3 || username.length > 64) throw new AppError('errors.auth.usernameLength');
  if (password.length < 8) throw new AppError('errors.auth.passwordLength');
  if (password !== confirmation) throw new AppError('errors.auth.confirm');
}
