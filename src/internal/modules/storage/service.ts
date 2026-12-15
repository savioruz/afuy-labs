// What the studio keeps on disk: sizes for the settings page and database backups.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { config, paths } from '../../shared/config.ts';
import { db } from '../../shared/db.ts';
import { countAll, listFinishedIds } from '../jobs/repository.ts';

const BACKUPS = path.join(config.dataDir, 'backups');
const SHOWN_BACKUPS = 8;

const fileSize = (file: string) => (fs.existsSync(file) ? fs.statSync(file).size : 0);

function dirSize(dir: string): number {
  if (!fs.existsSync(dir)) return 0;
  const { stdout } = spawnSync('du', ['-sk', dir], { encoding: 'utf8' });
  return (Number.parseInt(stdout, 10) || 0) * 1024;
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
  const names = fs.readdirSync(BACKUPS).filter((name) => name.endsWith('.db')).sort().reverse();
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
