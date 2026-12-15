import { error, redirect, type Actions, type ServerLoad } from '@sveltejs/kit';
import { approveStoryboard, approveVideo, archiveVideo, cancelVideo, destroyVideo, requestChanges, retryVideo, retryVideoJob, videoDetail } from '../modules/videos/service.ts';
import { respond } from './respond.ts';

export const load = (({ params }) => videoDetail(Number(params.id)) ?? error(404, 'Video tidak ditemukan')) satisfies ServerLoad;

export const actions = {
  resume: ({ params }) =>
    respond(() => {
      approveStoryboard(Number(params.id));
      return { ok: 'Storyboard disetujui; produksi lanjut ke narasi dan render.' };
    }),

  approve: ({ params }) =>
    respond(() => {
      approveVideo(Number(params.id));
      return { ok: 'Video disetujui.' };
    }),

  requestChanges: ({ params, request }) =>
    respond(async () => {
      const form = await request.formData();
      requestChanges(Number(params.id), String(form.get('note') ?? ''));
      return { ok: 'Job baru diantrekan dengan catatan revisi.' };
    }),

  archive: ({ params }) =>
    respond(() => {
      archiveVideo(Number(params.id));
      return { ok: 'Video diarsipkan.' };
    }),

  retry: ({ params }) =>
    respond(() => {
      retryVideo(Number(params.id));
      return { ok: 'Job baru diantrekan; adegan yang sudah selesai dipakai ulang.' };
    }),

  retryJob: ({ params, request }) =>
    respond(async () => {
      const form = await request.formData();
      retryVideoJob(Number(params.id), Number(form.get('jobId')));
      return { ok: 'Job dikembalikan ke antrean; tahap yang selesai dipakai ulang.' };
    }),

  cancel: ({ params }) =>
    respond(() => {
      cancelVideo(Number(params.id));
      return { ok: 'Produksi dibatalkan.' };
    }),

  destroy: ({ params }) =>
    respond(() => {
      destroyVideo(Number(params.id));
      redirect(303, '/videos');
    })
} satisfies Actions;
