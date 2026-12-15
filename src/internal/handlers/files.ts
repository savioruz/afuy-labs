import fs from 'node:fs';
import path from 'node:path';
import { error, type RequestHandler } from '@sveltejs/kit';
import { config } from '../shared/config.ts';
import { serveFile } from '../shared/file.ts';

const TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.srt': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/plain; charset=utf-8'
};

/** Serves media from the data folder only; the resolved path must stay inside it. */
export const GET: RequestHandler = ({ params, request }) => {
  const full = path.resolve(config.dataDir, params.path ?? '');
  const type = TYPES[path.extname(full).toLowerCase()];
  if (!type || !full.startsWith(config.dataDir + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) error(404, 'Not found');
  return serveFile(full, type, request);
};
