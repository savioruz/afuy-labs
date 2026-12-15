import type { Actions, ServerLoad } from '@sveltejs/kit';
import { countAll, countByStatus, listJobs } from '../modules/jobs/repository.ts';
import { cancel, retry } from '../modules/jobs/service.ts';
import { t } from '../shared/i18n.ts';
import { respond } from './respond.ts';

export const load = (({ url }) => {
  const status = url.searchParams.get('status') ?? 'all';
  return { jobs: listJobs(status === 'all' ? null : status), status, counts: countByStatus(), total: countAll() };
}) satisfies ServerLoad;

const jobId = async (request: Request) => Number((await request.formData()).get('id'));

export const actions = {
  cancel: ({ request }) =>
    respond(async () => {
      const id = await jobId(request);
      cancel(id);
      return { ok: t('jobs.ok.cancel', { id }) };
    }),

  retry: ({ request }) =>
    respond(async () => {
      const id = await jobId(request);
      retry(id);
      return { ok: t('jobs.ok.retry', { id }) };
    })
} satisfies Actions;
