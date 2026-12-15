/** Presentation helpers shared by pages. */
export const STATUS = {
  draft: { label: 'Draf', tone: 'gray' },
  queued: { label: 'Antre', tone: 'gray' },
  running: { label: 'Berjalan', tone: 'blue' },
  awaiting_review: { label: 'Tunggu review', tone: 'purple' },
  ready_for_review: { label: 'Siap ditinjau', tone: 'teal' },
  changes_requested: { label: 'Minta revisi', tone: 'magenta' },
  approved: { label: 'Disetujui', tone: 'green' },
  archived: { label: 'Arsip', tone: 'gray' },
  failed: { label: 'Gagal', tone: 'red' },
  cancelled: { label: 'Dibatalkan', tone: 'gray' },
  done: { label: 'Selesai', tone: 'green' }
};

const DATE = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
const DATE_SHORT = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' });

/** SQLite datetime('now') is UTC without a zone marker. */
function toDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  const text = String(value);
  return new Date(text.includes('T') ? text : `${text.replace(' ', 'T')}Z`);
}

export function fmtDate(value) {
  const date = toDate(value);
  return date && !Number.isNaN(date.getTime()) ? DATE.format(date) : '—';
}

export function fmtDay(value) {
  const date = toDate(value);
  return date && !Number.isNaN(date.getTime()) ? DATE_SHORT.format(date) : '—';
}

export function fmtDuration(ms) {
  if (ms == null || !Number.isFinite(Number(ms))) return '—';
  const seconds = Math.round(Number(ms) / 1000);
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} m ${seconds % 60} s`;
  return `${Math.floor(minutes / 60)} j ${minutes % 60} m`;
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
