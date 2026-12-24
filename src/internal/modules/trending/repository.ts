import type { SQLInputValue } from 'node:sqlite';
import { all, get, run, tx } from '../../shared/db.ts';
import type { NewTrend, Trend, TrendFilters, TrendKind, TrendPlatform } from './model.ts';

const TREND_SELECT = `SELECT t.id, t.run_date, t.platform, t.kind, t.title, t.author, t.link, t.duration_s, t.rank, t.plays, t.region, t.query, t.channel_id, t.fetched_at, t.raw_json, t.used_at, n.name AS channel_name FROM trends t LEFT JOIN niches n ON n.id = t.channel_id`;

export function listTrendDates(): string[] {
  return all<{ run_date: string }>('SELECT DISTINCT run_date FROM trends ORDER BY run_date DESC LIMIT 60').map((row) => row.run_date);
}

export function listTrends({ date = null, platform = null, channelId = null, kind = null }: TrendFilters): Trend[] {
  const where = [
    '(? IS NULL OR t.run_date = ?)',
    '(? IS NULL OR t.platform = ?)',
    '(? IS NULL OR t.channel_id = ?)',
    '(? IS NULL OR t.kind = ?)'
  ];
  const params: SQLInputValue[] = [date, date, platform, platform, channelId, channelId, kind, kind];
  return all<Trend>(
    `${TREND_SELECT} WHERE ${where.join(' AND ')} ORDER BY CASE t.kind WHEN 'song' THEN 0 WHEN 'hashtag' THEN 1 ELSE 2 END, t.rank IS NULL, t.rank, t.id`,
    ...params
  );
}

export function findTrend(id: number) {
  return get<Trend>(`${TREND_SELECT} WHERE t.id = ?`, id);
}

/** Replace one query's rows for a day and return the new ids in the order of `rows`. */
export function replaceTrends(runDate: string, query: string, channelId: number | null, region: string, rows: NewTrend[]): number[] {
  return tx(() => {
    run('DELETE FROM trends WHERE run_date = ? AND query = ? AND channel_id IS ?', runDate, query, channelId);
    return rows.map((row) =>
      Number(
        run(
          `INSERT INTO trends (run_date, platform, kind, title, author, link, duration_s, rank, plays, region, query, channel_id, raw_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          runDate,
          row.platform,
          row.kind,
          row.title,
          row.author ?? null,
          row.link ?? null,
          row.durationS ?? null,
          row.rank ?? null,
          row.plays ?? null,
          region,
          query,
          channelId,
          row.raw === undefined ? null : JSON.stringify(row.raw).slice(0, 8000)
        ).lastInsertRowid
      )
    );
  });
}

export function updateTrendChannel(id: number, channelId: number | null) {
  run('UPDATE trends SET channel_id = ? WHERE id = ? AND channel_id IS NULL', channelId, id);
}

export function markTrendUsed(id: number) {
  run("UPDATE trends SET used_at = datetime('now') WHERE id = ? AND used_at IS NULL", id);
}

export function logTrendFetch(entry: {
  purpose: string;
  query: string;
  credits: number;
  items: number;
  ok: boolean;
  note?: string | null;
}) {
  run(
    'INSERT INTO trend_fetches (purpose, query, credits, items, ok, note) VALUES (?, ?, ?, ?, ?, ?)',
    entry.purpose,
    entry.query.slice(0, 200),
    entry.credits,
    entry.items,
    entry.ok ? 1 : 0,
    entry.note ?? null
  );
}

export function hasTrendFetchToday(runDate: string): boolean {
  return Boolean(
    get<{ ok: number }>(
      "SELECT 1 AS ok FROM trend_fetches WHERE ok = 1 AND purpose NOT LIKE 'lock:%' AND date(started_at, 'localtime') = ? LIMIT 1",
      runDate
    )
  );
}

export function lockTrendRun(): boolean {
  return tx(() => {
    const active = get<{ n: number }>(
      "SELECT COUNT(*) AS n FROM trend_fetches WHERE purpose LIKE 'lock:%' AND started_at > datetime('now', '-10 minutes')"
    );
    if (active?.n) return false;
    run("INSERT INTO trend_fetches (purpose, query, credits, items, ok) VALUES ('lock:running', '', 0, 0, 0)");
    return true;
  });
}

export function unlockTrendRun() {
  run("DELETE FROM trend_fetches WHERE purpose = 'lock:running'");
}

/** SerpAPI credits used since the first day of the current local month (all purposes). */
export function monthCredits(): number {
  const row = get<{ n: number }>(
    "SELECT COALESCE(SUM(credits), 0) AS n FROM serpapi_calls WHERE date(started_at, 'localtime') >= date('now', 'localtime', 'start of month')"
  );
  return row?.n ?? 0;
}

export function lastTrendFetch() {
  return get<{ started_at: string; purpose: string; query: string | null; ok: number; items: number; note: string | null }>(
    "SELECT started_at, purpose, query, ok, items, note FROM trend_fetches WHERE purpose NOT LIKE 'lock:%' ORDER BY id DESC LIMIT 1"
  );
}
