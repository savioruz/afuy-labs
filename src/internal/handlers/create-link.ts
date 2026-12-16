import { fail, isRedirect, redirect, type Actions, type ServerLoad } from '@sveltejs/kit';
import { analyzeLink, createTopicFromLink } from '../modules/links/service.ts';
import { listNiches } from '../modules/niches/repository.ts';
import { getSettings } from '../modules/settings/repository.ts';
import { t } from '../shared/i18n.ts';
import { messageOf } from '../shared/errors.ts';
import { respond } from './respond.ts';

export const load = (({ url }) => ({
  prefill: { link: url.searchParams.get('link') ?? '' },
  channels: listNiches()
})) satisfies ServerLoad;

const read = async (request: Request) => Object.fromEntries(await request.formData());

export const actions = {
  analyze: async ({ request }) => {
    const { url } = await read(request);
    try {
      return { analysis: await analyzeLink(String(url ?? ''), getSettings().default_language) };
    } catch (error) {
      if (isRedirect(error)) throw error;
      // Keep the pasted link in the form so the user can edit it after a failed read.
      return fail(400, { error: messageOf(error), url: String(url ?? '') });
    }
  },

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
