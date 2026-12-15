export interface Credentials {
  username: string;
  password: string;
}

export function parseCredentials(form: FormData): Credentials {
  return { username: String(form.get('username') ?? '').trim(), password: String(form.get('password') ?? '') };
}

/** First-run account form: the same credentials plus the rules a new password must meet. */
export function assertNewAccount({ username, password }: Credentials, confirmation: string) {
  if (username.length < 3 || username.length > 64) throw new Error('Nama pengguna 3–64 karakter.');
  if (password.length < 8) throw new Error('Kata sandi minimal 8 karakter.');
  if (password !== confirmation) throw new Error('Konfirmasi kata sandi tidak cocok.');
}
