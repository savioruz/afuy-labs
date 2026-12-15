import { redirect, type Actions, type ServerLoad } from '@sveltejs/kit';
import { analyzeLink, createTopicFromLink } from '../modules/links/service.ts';
import { listNiches } from '../modules/niches/repository.ts';
import { getSettings } from '../modules/settings/repository.ts';
import { t } from '../shared/i18n.ts';
import { respond } from './respond.ts';

export const load = (({ url }) => ({
  prefill: { link: url.searchParams.get('link') ?? '' },
  channels: listNiches()
})) satisfies ServerLoad;

const read = async (request: Request) => Object.fromEntries(await request.formData());

export const actions = {
  analyze: ({ request }) =>
    respond(async () => {
      const { url } = await read(request);
      return { analysis: await analyzeLink(String(url ?? ''), getSettings().default_language) };
    }),

  saveInbox: ({ request }) =>
    respond(async () => {
      const saved = createTopicFromLink(await read(request));
      return { ok: t('links.ok.saved'), saved };
    }),

  createVideo: async ({ request }) => {
    const saved = createTopicFromLink(await read(request));
    const query = new URLSearchParams({
      topic: saved.title,
      brief: saved.brief,
      duration: String(saved.duration),
      topicId: String(saved.id),
      ...(saved.nicheId ? { nicheId: String(saved.nicheId) } : {})
    });
    redirect(303, `/create/topic?${query}`);
  }
} satisfies Actions;
