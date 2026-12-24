import { error, redirect, type Actions, type ServerLoad } from '@sveltejs/kit';
import {
  approveStoryboard,
  approveVideo,
  archiveVideo,
  cancelVideo,
  destroyVideo,
  requestChanges,
  retryVideo,
  retryVideoJob,
  videoDetail
} from '../modules/videos/service.ts';
import { t } from '../shared/i18n.ts';
import { respond } from './respond.ts';

export const load = (({ params }) => videoDetail(Number(params.id)) ?? error(404, t('errors.video.notFound'))) satisfies ServerLoad;

export const actions = {
  resume: ({ params }) =>
    respond(() => {
      approveStoryboard(Number(params.id));
      return { ok: t('video.ok.resume') };
    }),

  approve: ({ params }) =>
    respond(() => {
      approveVideo(Number(params.id));
      return { ok: t('video.ok.approve') };
    }),

  requestChanges: ({ params, request }) =>
    respond(async () => {
      const form = await request.formData();
      requestChanges(Number(params.id), String(form.get('note') ?? ''));
      return { ok: t('video.ok.requestChanges') };
    }),

  archive: ({ params }) =>
    respond(() => {
      archiveVideo(Number(params.id));
      return { ok: t('video.ok.archive') };
    }),

  retry: ({ params }) =>
    respond(() => {
      retryVideo(Number(params.id));
      return { ok: t('video.ok.retry') };
    }),

  retryJob: ({ params, request }) =>
    respond(async () => {
      const form = await request.formData();
      retryVideoJob(Number(params.id), Number(form.get('jobId')));
      return { ok: t('video.ok.retryJob') };
    }),

  cancel: ({ params }) =>
    respond(() => {
      cancelVideo(Number(params.id));
      return { ok: t('video.ok.cancel') };
    }),

  destroy: ({ params }) =>
    respond(() => {
      destroyVideo(Number(params.id));
      redirect(303, '/videos');
    })
} satisfies Actions;
