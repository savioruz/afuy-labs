import fs from 'node:fs';
import { error, type RequestHandler } from '@sveltejs/kit';
import { findStyle } from '../modules/styles/repository.ts';
import { posterFile } from '../modules/styles/service.ts';
import { t } from '../shared/i18n.ts';

export const GET: RequestHandler = ({ params }) => {
  const style = findStyle(Number(params.id));
  const file = style?.origin === 'bundled' && posterFile(style.slug);
  if (!file) error(404, t('errors.style.posterMissing'));
  return new Response(fs.readFileSync(file), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=3600' } });
};
