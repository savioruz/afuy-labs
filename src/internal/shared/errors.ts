/** Message of anything that was thrown, for logs and form errors. */
export function messageOf(error: unknown, fallback = 'Terjadi kesalahan.'): string {
  if (error instanceof Error && error.message) return error.message;
  return typeof error === 'string' && error ? error : fallback;
}

/** Trim upstream errors to something safe for the UI: no payloads, no key-shaped tokens. */
export function safeErrorText(error: unknown): string {
  const raw = error instanceof Error && 'safeMessage' in error ? String(error.safeMessage) : messageOf(error);
  return raw.split('\n').slice(0, 4).join('\n').replace(/[A-Za-z0-9_-]{28,}/g, '…').slice(0, 600);
}
