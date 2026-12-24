// What the studio keeps on disk: sizes for the settings page and database backups.
import fs from 'node:fs';
import path from 'node:path';
import { config, paths } from '../../shared/config.ts';
import { db } from '../../shared/db.ts';
import { countAll, listFinishedIds } from '../jobs/repository.ts';

const BACKUPS = path.join(config.dataDir, 'backups');
const SHOWN_BACKUPS = 8;

const fileSize = (file: string) => (fs.existsSync(file) ? fs.statSync(file).size : 0);

function dirSize(dir: string): number {
  try {
    const stats = fs.lstatSync(dir);
    if (stats.isFile()) return stats.size;
    if (!stats.isDirectory()) return 0;

    const entries = fs.opendirSync(dir);
    let bytes = 0;
    try {
      let entry;
      while ((entry = entries.readSync()) !== null) {
        bytes += dirSize(path.join(dir, entry.name));
      }
    } finally {
      entries.closeSync();
    }
    return bytes;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT' || (error as NodeJS.ErrnoException).code === 'ENOTDIR') return 0;
    throw error;
  }
}

export function storageReport() {
  return {
    dataDir: config.dataDir,
    dbPath: config.dbPath,
    dbBytes: fileSize(config.dbPath),
    dataBytes: dirSize(config.dataDir),
    jobsBytes: dirSize(paths.jobs),
    videosBytes: dirSize(paths.videos),
    stylesBytes: dirSize(paths.styles),
    workspaces: countAll(),
    finished: listFinishedIds().length
  };
}

/** Newest database backups first. */
export function listBackups() {
  if (!fs.existsSync(BACKUPS)) return [];
  const names = fs
    .readdirSync(BACKUPS)
    .filter((name) => name.endsWith('.db'))
    .sort()
    .reverse();
  return names.slice(0, SHOWN_BACKUPS).map((name) => ({ name, bytes: fileSize(path.join(BACKUPS, name)) }));
}

/** A consistent copy of the live database, WAL included. */
export function backupDatabase() {
  fs.mkdirSync(BACKUPS, { recursive: true });
  const name = `studio-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.db`;
  const target = path.join(BACKUPS, name);
  db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
  return { name, bytes: fileSize(target) };
}
