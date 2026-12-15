import type { Actions, ServerLoad } from '@sveltejs/kit';
import { classifyTopic } from '../modules/assist/service.ts';
import { countInbox, countUnassigned, deleteNiche, deleteTopic, findNiche, findTopic, listNiches, listTopics } from '../modules/niches/repository.ts';
import { applyClassification, createNiche, createTopic, setTopicStatus, updateNiche, updateTopic } from '../modules/niches/service.ts';
import { getSettings } from '../modules/settings/repository.ts';
import { respond } from './respond.ts';

export const load = (({ url }) => {
  const nicheId = Number(url.searchParams.get('niche')) || null;
  const status = url.searchParams.get('status') ?? '';
  const niches = listNiches();
  const topics = listTopics({ nicheId, status: status || null });
  return { niches, topics, nicheId, status, counts: { niches: niches.length, topics: topics.length, inbox: countInbox(), unassigned: countUnassigned() } };
}) satisfies ServerLoad;

const read = async (request: Request) => Object.fromEntries(await request.formData());

export const actions = {
  createNiche: ({ request }) =>
    respond(async () => {
      const { name, description } = await read(request);
      createNiche({ name, description });
      return { ok: 'Niche ditambahkan.' };
    }),

  updateNiche: ({ request }) =>
    respond(async () => {
      const { id, name, description } = await read(request);
      updateNiche(Number(id), { name, description });
      return { ok: 'Niche diperbarui.' };
    }),

  deleteNiche: ({ request }) =>
    respond(async () => {
      deleteNiche(Number((await read(request)).id));
      return { ok: 'Niche dihapus; topiknya tetap ada tanpa niche.' };
    }),

  addTopic: ({ request }) =>
    respond(async () => {
      const { topic, nicheId } = await read(request);
      return { ok: `Topik #${createTopic({ topic, nicheId })} ditambahkan.` };
    }),

  classify: ({ request }) =>
    respond(async () => {
      const id = Number((await read(request)).id);
      const topic = findTopic(id);
      if (!topic) throw new Error('Topik tidak ditemukan.');
      const result = await classifyTopic({ topic: topic.topic, niches: listNiches(), language: getSettings().default_language });
      const { nicheId, created } = applyClassification(id, result);
      const { confidence, reason, title, brief, duration, classifier } = result;
      return { classified: { id, nicheId, nicheName: nicheId ? (findNiche(nicheId)?.name ?? null) : null, created, confidence, reason, title, brief, duration, classifier } };
    }),

  status: ({ request }) =>
    respond(async () => {
      const { id, status } = await read(request);
      setTopicStatus(Number(id), String(status));
      return { ok: 'Status topik diperbarui.' };
    }),

  updateTopic: ({ request }) =>
    respond(async () => {
      const { id, topic, nicheId } = await read(request);
      updateTopic(Number(id), { topic, nicheId });
      return { ok: 'Topik diperbarui.' };
    }),

  deleteTopic: ({ request }) =>
    respond(async () => {
      deleteTopic(Number((await read(request)).id));
      return { ok: 'Topik dihapus.' };
    })
} satisfies Actions;
