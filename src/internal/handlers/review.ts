import type { Actions } from '@sveltejs/kit';
import { listVideos } from '../modules/videos/repository.ts';
import { approveVideo, requestChanges } from '../modules/videos/service.ts';
import { t } from '../shared/i18n.ts';
import { respond } from './respond.ts';

export const load = () => ({ videos: listVideos({ status: 'ready_for_review' }) });

export const actions = {
  approve: ({ request }) =>
    respond(async () => {
      const form = await request.formData();
      return { ok: t('review.ok.approve', { title: approveVideo(Number(form.get('id'))).title }) };
    }),

  requestChanges: ({ request }) =>
    respond(async () => {
      const form = await request.formData();
      const id = Number(form.get('id'));
      requestChanges(id, String(form.get('note') ?? ''));
      return { ok: t('review.ok.requestChanges', { id }) };
    })
} satisfies Actions;
