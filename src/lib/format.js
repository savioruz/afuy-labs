/** Presentation helpers shared by pages. All language-specific text comes from the catalogue. */
import { intlLocale, translate } from './i18n/index.ts';

/** Tones for status tags; labels come from the `status.<value>` messages. */
export const STATUS = {
  draft: { tone: 'gray' },
  queued: { tone: 'gray' },
  running: { tone: 'blue' },
  awaiting_review: { tone: 'purple' },
  ready_for_review: { tone: 'teal' },
  changes_requested: { tone: 'magenta' },
  approved: { tone: 'green' },
  archived: { tone: 'gray' },
  failed: { tone: 'red' },
  cancelled: { tone: 'gray' },
  done: { tone: 'green' }
};

const dateFormatters = new Map();
function formatter(locale, withTime) {
  const key = `${locale}:${withTime}`;
  if (!dateFormatters.has(key)) {
    dateFormatters.set(
      key,
      new Intl.DateTimeFormat(intlLocale(locale), withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' })
    );
  }
  return dateFormatters.get(key);
}

/** SQLite datetime('now') is UTC without a zone marker. */
function toDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  const text = String(value);
  return new Date(text.includes('T') ? text : `${text.replace(' ', 'T')}Z`);
}

export function fmtDate(value, locale = 'id') {
  const date = toDate(value);
  return date && !Number.isNaN(date.getTime()) ? formatter(locale, true).format(date) : '—';
}

export function fmtDay(value, locale = 'id') {
  const date = toDate(value);
  return date && !Number.isNaN(date.getTime()) ? formatter(locale, false).format(date) : '—';
}

export function fmtDuration(ms, locale = 'id') {
  if (ms == null || !Number.isFinite(Number(ms))) return '—';
  const s = translate(locale, 'common.seconds');
  const m = translate(locale, 'common.minutes');
  const h = translate(locale, 'common.hours');
  const seconds = Math.round(Number(ms) / 1000);
  if (seconds < 60) return `${seconds} ${s}`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} ${m} ${seconds % 60} ${s}`;
  return `${Math.floor(minutes / 60)} ${h} ${minutes % 60} ${m}`;
}

export function money(value) {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n) || n === 0) return '$0';
  return n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`;
}

export function truncate(text, length = 90) {
  const value = String(text ?? '');
  return value.length > length ? `${value.slice(0, length - 1)}…` : value;
}
