import { fail, redirect, type Actions, type ServerLoad } from '@sveltejs/kit';
import { listCharacters } from '../modules/characters/service.ts';
import { listNiches } from '../modules/niches/repository.ts';
import { listPresets } from '../modules/presets/repository.ts';
import { getSettings } from '../modules/settings/repository.ts';
import { listStyleOptions } from '../modules/styles/repository.ts';
import { parseCreateMusic, readMusicForm } from '../modules/videos/dto.ts';
import { createMusicVideo } from '../modules/videos/service.ts';
import { messageOf } from '../shared/errors.ts';

export const load = (({ url }) => {
  const param = (name: string) => url.searchParams.get(name) ?? '';
  return {
    prefill: {
      song: param('song'),
      artist: param('artist'),
      duration: param('duration'),
      channelId: param('channelId'),
      link: param('link')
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
    const values = readMusicForm(form);
    let id: number;
    try {
      id = await createMusicVideo(parseCreateMusic(values, form));
    } catch (error) {
      return fail(400, { error: messageOf(error), values });
    }
    redirect(303, `/videos/${id}`);
  }
} satisfies Actions;
