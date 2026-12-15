import { error, type Actions, type ServerLoad } from '@sveltejs/kit';
import { findJob, findStats, listStages } from '../modules/jobs/repository.ts';
import { cancel, retry } from '../modules/jobs/service.ts';
import { findVideo } from '../modules/videos/repository.ts';
import { t } from '../shared/i18n.ts';
import { respond } from './respond.ts';

export const load = (({ params }) => {
  const job = findJob(Number(params.id));
  if (!job) error(404, t('errors.job.notFound'));
  return {
    job,
    video: job.video_id ? findVideo(job.video_id) : null,
    stages: listStages(job.id),
    stats: findStats(job.id) ?? null,
    polling: ['queued', 'running'].includes(job.status)
  };
}) satisfies ServerLoad;

export const actions = {
  cancel: ({ params }) =>
    respond(() => {
      cancel(Number(params.id));
      return { ok: t('job.ok.cancel') };
    }),

  retry: ({ params }) =>
    respond(() => {
      retry(Number(params.id));
      return { ok: t('job.ok.retry') };
    })
} satisfies Actions;
