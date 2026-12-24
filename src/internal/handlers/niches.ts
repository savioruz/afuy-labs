import type { Actions, ServerLoad } from '@sveltejs/kit';
import { listCharacters } from '../modules/characters/service.ts';
import { classifyTopic } from '../modules/assist/service.ts';
import type { TopicScope } from '../modules/niches/model.ts';
import {
  countTopicsByStatus,
  countUnassigned,
  deleteTopic,
  findNiche,
  findTopic,
  listNiches,
  listTopics
} from '../modules/niches/repository.ts';
import {
  applyClassification,
  createChannel,
  createTopics,
  moveTopic,
  removeChannel,
  setTopicStatus,
  updateChannel
} from '../modules/niches/service.ts';
import { listPresets } from '../modules/presets/repository.ts';
import { getSettings } from '../modules/settings/repository.ts';
import { AppError } from '../shared/errors.ts';
import { t } from '../shared/i18n.ts';
import { respond } from './respond.ts';

function readScope(url: URL): TopicScope {
  const value = url.searchParams.get('channel');
  return value === 'none' ? 'none' : Number(value) || null;
}

export const load = (({ url }) => {
  const scope = readScope(url);
  const status = url.searchParams.get('status') ?? '';
  return {
    channels: listNiches(),
    characters: listCharacters(),
    presets: listPresets({ enabledOnly: true }),
    topics: listTopics({ scope, status: status || null }),
    statusCounts: countTopicsByStatus(scope),
    unassigned: countUnassigned(),
    scope,
    status
  };
}) satisfies ServerLoad;

const channelId = (value: FormDataEntryValue | null) => Number(value) || null;

export const actions = {
  createChannel: ({ request }) =>
    respond(async () => ({ ok: t('niches.ok.create', { name: await createChannel(await request.formData()) }) })),

  updateChannel: ({ request }) =>
    respond(async () => {
      const form = await request.formData();
      await updateChannel(Number(form.get('id')), form);
      return { ok: t('niches.ok.update') };
    }),

  deleteChannel: ({ request }) =>
    respond(async () => {
      removeChannel(Number((await request.formData()).get('id')));
      return { ok: t('niches.ok.deleteNiche') };
    }),

  addTopics: ({ request }) =>
    respond(async () => {
      const form = await request.formData();
      return { ok: t('niches.ok.addTopics', { n: createTopics(form.get('topics'), channelId(form.get('nicheId'))) }) };
    }),

  classify: ({ request }) =>
    respond(async () => {
      const id = Number((await request.formData()).get('id'));
      const topic = findTopic(id);
      if (!topic) throw new AppError('errors.topic.notFound');
      const result = await classifyTopic({ topic: topic.topic, niches: listNiches(), language: getSettings().default_language });
      applyClassification(id, result);
      const { nicheId, newNiche, confidence, reason, title, brief, duration, classifier } = result;
      return {
        classified: {
          id,
          topic: topic.topic,
          nicheId,
          channelName: nicheId ? (findNiche(nicheId)?.name ?? null) : null,
          suggested: newNiche,
          confidence,
          reason,
          title,
          brief,
          duration,
          classifier
        }
      };
    }),

  status: ({ request }) =>
    respond(async () => {
      const form = await request.formData();
      setTopicStatus(Number(form.get('id')), String(form.get('status')));
      return { ok: t('niches.ok.topicStatus') };
    }),

  move: ({ request }) =>
    respond(async () => {
      const form = await request.formData();
      moveTopic(Number(form.get('id')), channelId(form.get('nicheId')));
      return { ok: t('niches.ok.topicMoved') };
    }),

  deleteTopic: ({ request }) =>
    respond(async () => {
      deleteTopic(Number((await request.formData()).get('id')));
      return { ok: t('niches.ok.deleteTopic') };
    })
} satisfies Actions;
