import { error, type Actions, type ServerLoad } from '@sveltejs/kit';
import { parseVersionForm } from '../modules/styles/dto.ts';
import { activateVersion, createVersion, diffLines, posterFile, rollbackVersion, styleWithVersions, versionContent } from '../modules/styles/service.ts';
import { parseJson } from '../shared/json.ts';
import { respond } from './respond.ts';

export const load = (({ params, url }) => {
  const bundle = styleWithVersions(Number(params.id));
  if (!bundle) error(404, 'Style tidak ditemukan');
  const { style, versions, active } = bundle;

  const aId = Number(url.searchParams.get('a')) || versions[1]?.id || null;
  const bId = Number(url.searchParams.get('b')) || active.id;
  const from = versions.find((version) => version.id === aId);
  const to = versions.find((version) => version.id === bId);
  let aNo = 1;
  let bNo = 1;
  const diff =
    from && to && from !== to
      ? diffLines(versionContent(from), versionContent(to)).map((row) => ({ ...row, aNo: row.type === 'add' ? null : aNo++, bNo: row.type === 'del' ? null : bNo++ }))
      : null;

  return {
    ...bundle,
    style: { ...style, uses: parseJson<string[]>(style.uses, []), needs: parseJson<string[]>(style.needs, []) },
    diff,
    aId,
    bId,
    hasPoster: posterFile(style.slug) !== null
  };
}) satisfies ServerLoad;

const versionId = async (request: Request) => Number((await request.formData()).get('versionId'));

export const actions = {
  save: ({ params, request }) =>
    respond(async () => {
      const { content, note } = parseVersionForm(await request.formData());
      return { ok: `Versi baru disimpan dan diaktifkan (#${createVersion(Number(params.id), content, note)}).` };
    }),

  activate: ({ params, request }) =>
    respond(async () => {
      activateVersion(Number(params.id), await versionId(request));
      return { ok: 'Versi dipilih sebagai aktif. Riwayat tidak berubah.' };
    }),

  rollback: ({ params, request }) =>
    respond(async () => ({ ok: `Rollback membuat versi baru (#${rollbackVersion(Number(params.id), await versionId(request))}). Versi lama tetap utuh.` }))
} satisfies Actions;
