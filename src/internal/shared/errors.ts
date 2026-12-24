import type { MessageKey, MessageParams } from '#lib/i18n/index.ts';
import { serverLocale, t } from './i18n.ts';

/** An error whose user-facing text comes from the message catalogue in the current locale. */
export class AppError extends Error {
  constructor(
    readonly key: MessageKey,
    readonly params?: MessageParams
  ) {
    super(t(key, params));
    this.name = 'AppError';
  }
}

/** Message of anything that was thrown, for logs and form errors. */
export function messageOf(error: unknown, fallback?: string): string {
  if (error instanceof AppError) return t(error.key, error.params);
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  return fallback ?? t('errors.generic');
}

/** Trim upstream errors to something safe for the UI: no payloads, no key-shaped tokens. */
export function safeErrorText(error: unknown): string {
  const raw = error instanceof Error && 'safeMessage' in error ? String(error.safeMessage) : messageOf(error);
  return raw
    .split('\n')
    .slice(0, 4)
    .join('\n')
    .replace(/[A-Za-z0-9_-]{28,}/g, '…')
    .slice(0, 600);
}

/** Translate a message key in the server's current locale. */
export function msg(key: MessageKey, params?: MessageParams): string {
  return t(key, params);
}

export { serverLocale };
