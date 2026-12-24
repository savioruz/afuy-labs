import { error, redirect, type Actions, type ServerLoad } from '@sveltejs/kit';
import { parseVersionForm } from '../modules/styles/dto.ts';
import { findStyle } from '../modules/styles/repository.ts';
import {
  activateVersion,
  createCustomStyle,
  createVersion,
  diffLines,
  posterFile,
  rollbackVersion,
  styleWithVersions,
  updateCustomStyle,
  versionContent
} from '../modules/styles/service.ts';
import { parseJson } from '../shared/json.ts';
import { t } from '../shared/i18n.ts';
import { respond } from './respond.ts';

export const load = (({ params, url }) => {
  const bundle = styleWithVersions(Number(params.id));
  if (!bundle) error(404, t('errors.style.notFound'));
  const { style, versions, active } = bundle;

  const aId = Number(url.searchParams.get('a')) || versions[1]?.id || null;
  const bId = Number(url.searchParams.get('b')) || active.id;
  const from = versions.find((version) => version.id === aId);
  const to = versions.find((version) => version.id === bId);
  let aNo = 1;
  let bNo = 1;
  const diff =
    from && to && from !== to
      ? diffLines(versionContent(from), versionContent(to)).map((row) => ({
          ...row,
          aNo: row.type === 'add' ? null : aNo++,
          bNo: row.type === 'del' ? null : bNo++
        }))
      : null;

  return {
    ...bundle,
    style: { ...style, uses: parseJson<string[]>(style.uses, []), needs: parseJson<string[]>(style.needs, []) },
    diff,
    aId,
    bId,
    hasPoster: style.origin === 'bundled' && posterFile(style.slug) !== null,
    sourceStyle: style.source_style_id ? (findStyle(style.source_style_id) ?? null) : null
  };
}) satisfies ServerLoad;

const versionId = async (request: Request) => Number((await request.formData()).get('versionId'));

export const actions = {
  duplicate: ({ params }) =>
    respond(() => {
      const id = createCustomStyle(new FormData(), Number(params.id));
      redirect(303, `/styles/${id}`);
    }),

  metadata: ({ params, request }) =>
    respond(async () => {
      updateCustomStyle(Number(params.id), await request.formData());
      return { ok: t('styles.custom.saved') };
    }),

  save: ({ params, request }) =>
    respond(async () => {
      const { content, note } = parseVersionForm(await request.formData());
      return { ok: t('styles.ok.save', { id: createVersion(Number(params.id), content, note) }) };
    }),

  activate: ({ params, request }) =>
    respond(async () => {
      activateVersion(Number(params.id), await versionId(request));
      return { ok: t('styles.ok.activate') };
    }),

  rollback: ({ params, request }) =>
    respond(async () => ({ ok: t('styles.ok.rollback', { id: rollbackVersion(Number(params.id), await versionId(request)) }) }))
} satisfies Actions;
