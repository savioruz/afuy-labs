import { fail, redirect, type Actions, type ServerLoad } from '@sveltejs/kit';
import { listCharacters } from '../modules/characters/service.ts';
import { listNiches } from '../modules/niches/repository.ts';
import { listPresets } from '../modules/presets/repository.ts';
import { getSettings } from '../modules/settings/repository.ts';
import { listStyleOptions } from '../modules/styles/repository.ts';
import { parseCreateVideo, readVideoForm } from '../modules/videos/dto.ts';
import { createVideo } from '../modules/videos/service.ts';
import { messageOf } from '../shared/errors.ts';

export const load = (({ url }) => {
  // Query params come from the channel page (topic → "Buat video").
  const param = (name: string) => url.searchParams.get(name) ?? '';
  return {
    prefill: {
      topic: param('topic'),
      brief: param('brief'),
      duration: param('duration'),
      topicId: param('topicId'),
      nicheId: param('nicheId')
    },
    niches: listNiches(),
    characters: listCharacters(),
    styles: listStyleOptions(),
    presets: listPresets({ enabledOnly: true }),
    defaults: getSettings()
  };
}) satisfies ServerLoad;

export const actions = {
  default: async ({ request }) => {
    const form = await request.formData();
    const values = readVideoForm(form);
    let id: number;
    try {
      id = await createVideo(parseCreateVideo(values, form));
    } catch (error) {
      return fail(400, { error: messageOf(error), values });
    }
    redirect(303, `/videos/${id}`);
  }
} satisfies Actions;
