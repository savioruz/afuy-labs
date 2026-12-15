import { error } from '@sveltejs/kit';
import { exportProviders } from '../modules/providers/backup.ts';

/** Providers with their keys still encrypted, for moving the studio to another machine. */
export const GET = () => {
  const data = exportProviders();
  if (!data.providers.length) error(404, 'Belum ada provider untuk diekspor');
  const stamp = data.exportedAt.slice(0, 19).replace(/[:T]/g, '-');
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="afuy-providers-${stamp}.json"`,
      'cache-control': 'no-store'
    }
  });
};
