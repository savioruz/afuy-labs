// SQLite via Node's built-in driver (node:sqlite); Bun implements the same module.
// Shared by the SvelteKit server and worker/worker.mjs. One writer process at a time is plenty for a local studio.
import fs from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.ts';

// Schema lives in src/migrations/NNNN_name.sql. The file order is the version: the
// database's PRAGMA user_version counts how many files have been applied, so a file is
// never re-run. Add a new file with the next number; never edit an applied one.
const MIGRATIONS_DIR_CANDIDATES = [
  path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'migrations'),
  path.join(config.root, 'src', 'migrations')
];

function loadMigrations() {
  const dir = MIGRATIONS_DIR_CANDIDATES.find((candidate) => fs.existsSync(candidate));
  if (!dir) throw new Error(`Migrations folder not found (looked in ${MIGRATIONS_DIR_CANDIDATES.join(', ')}).`);
  const files = fs
    .readdirSync(dir)
    .filter((name) => /^\d{4}_[a-z0-9_]+\.sql$/.test(name))
    .sort();
  if (!files.length) throw new Error(`No migration files in ${dir}.`);
  files.forEach((name, index) => {
    const number = Number(name.slice(0, 4));
    if (number !== index + 1) throw new Error(`Migrations are out of order: ${name} (expected ${String(index + 1).padStart(4, '0')}).`);
  });
  return files.map((name) => ({ name, sql: fs.readFileSync(path.join(dir, name), 'utf8') }));
}

const migrations = loadMigrations();

/**
 * Migrations are serialised with BEGIN IMMEDIATE and a copy of the file is kept first.
 * Two processes (dev server + worker) start together, and a migration killed midway
 * must never take the database with it.
 */
function migrate(db: DatabaseSync) {
  const version = () => Number(db.prepare('PRAGMA user_version').get()?.user_version ?? 0);
  if (version() >= migrations.length) return;
  backup(db, version());
  // Table rebuilds (new CHECK constraints) must not cascade into dependent tables.
  db.exec('PRAGMA foreign_keys = OFF');
  db.exec('BEGIN IMMEDIATE');
  try {
    const watched = ['providers', 'credentials', 'styles', 'videos', 'jobs', 'users'];
    const counts = () => {
      const out: Record<string, number | null> = {};
      for (const table of watched) {
        try {
          out[table] = Number(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()?.n ?? 0);
        } catch {
          out[table] = null;
        }
      }
      return out;
    };
    const before = counts();
    let v = version();
    while (v < migrations.length) {
      console.log(`Migration ${migrations[v].name}`);
      db.exec(migrations[v].sql);
      v += 1;
      db.exec(`PRAGMA user_version = ${v}`);
    }
    // A migration must never empty a table that had rows: that is data loss, not a change.
    const after = counts();
    const lost = Object.keys(before).filter((table) => (before[table] ?? 0) > 0 && (after[table] ?? 0) === 0);
    if (lost.length) throw new Error(`The migration would empty these tables: ${lost.join(', ')}; cancelled.`);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    db.exec('PRAGMA foreign_keys = ON');
    throw e;
  }
  db.exec('PRAGMA foreign_keys = ON');
  const broken = db.prepare('PRAGMA foreign_key_check').all();
  if (broken.length) console.warn(`Foreign key check: ${broken.length} orphan rows after migration.`);
}

function backup(db: DatabaseSync, fromVersion: number) {
  const target = `${config.dbPath}.bak-v${fromVersion}`;
  if (fs.existsSync(target)) return;
  // VACUUM INTO reads through the WAL and writes one self-contained file; copying the
  // main file alone can capture a 4 KB header while all rows still sit in the WAL.
  try {
    db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
    return;
  } catch (e) {
    console.warn(`VACUUM backup failed, trying a file copy: ${e instanceof Error ? e.message : String(e)}`);
  }
  try {
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  } catch {}
  try {
    if (fs.existsSync(config.dbPath) && fs.statSync(config.dbPath).size > 0) fs.copyFileSync(config.dbPath, target);
  } catch (e) {
    console.warn(`Database backup failed (${target}): ${e instanceof Error ? e.message : String(e)}`);
  }
}

function open() {
  fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
  const existedBefore = fs.existsSync(config.dbPath) && fs.statSync(config.dbPath).size > 0;
  const db = new DatabaseSync(config.dbPath);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 15000; PRAGMA wal_autocheckpoint = 256;');
  migrate(db);
  try {
    // PASSIVE, not TRUNCATE: another process (worker) may hold a snapshot, and resetting
    // the WAL under it leaves that connection reading the old database.
    db.exec('PRAGMA wal_checkpoint(PASSIVE)');
  } catch {}
  assertNotEmpty(db, existedBefore);
  return db;
}

/**
 * A silently re-created database looks exactly like a first run, which is how a lost
 * database goes unnoticed. Refuse to continue when the disk still holds a studio's
 * artefacts but the database is empty.
 */
function assertNotEmpty(db: DatabaseSync, existedBefore: boolean) {
  if (!existedBefore) return;
  const count = (table: string) => {
    try {
      return Number(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()?.n ?? 0);
    } catch {
      return 0;
    }
  };
  const empty = count('users') === 0 && count('styles') === 0 && count('videos') === 0;
  if (!empty) return;
  const artefacts = [path.join(config.dataDir, 'jobs'), path.join(config.dataDir, 'videos')].some(
    (dir) => fs.existsSync(dir) && fs.readdirSync(dir).length > 0
  );
  if (!artefacts) return;
  throw new Error(
    `Database ${config.dbPath} is empty, but the data folder holds artifacts. Do not continue: restore data/backups/*.db or run bun scripts/restore-from-artifacts.mjs. To start a new studio, move data/jobs and data/videos away first.`
  );
}

// one connection per process (survives Vite HMR in dev)
const g = globalThis as typeof globalThis & { __afuyLabsDb?: DatabaseSync };
export let db: DatabaseSync = (g.__afuyLabsDb ??= open());

/**
 * Drop and reopen the connection. A long-lived reader can fall behind (or be left with a
 * stale snapshot); the worker calls this when the queue says queued but claiming returns
 * nothing, instead of idling forever.
 */
export function reopenDb() {
  try {
    db.close();
  } catch {}
  g.__afuyLabsDb = open();
  db = g.__afuyLabsDb;
  return db;
}

// Rows are typed at the repository that owns the query; SQLite itself has no static types.
export const all = <T>(sql: string, ...params: SQLInputValue[]) => db.prepare(sql).all(...params) as T[];
export const get = <T>(sql: string, ...params: SQLInputValue[]) => db.prepare(sql).get(...params) as T | undefined;
export const run = (sql: string, ...params: SQLInputValue[]) => db.prepare(sql).run(...params);

/** Run fn inside one transaction; rolls back on any throw. */
export function tx<T>(fn: () => T): T {
  db.exec('BEGIN');
  try {
    const value = fn();
    db.exec('COMMIT');
    return value;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/** `SELECT COUNT(*) AS n …` as a number. */
export const count = (sql: string, ...params: SQLInputValue[]) => get<{ n: number }>(sql, ...params)?.n ?? 0;
