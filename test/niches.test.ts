import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseNiche, parseTopics } from '../src/internal/modules/niches/dto.ts';

const channelForm = (fields: Record<string, string | string[]>) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) for (const item of [value].flat()) form.append(key, item);
  return form;
};
const about = 'Sains sehari-hari lewat eksperimen dapur dan angka yang mudah dibayangkan.';

test('a channel keeps one @ on its handle and needs a description and a platform', () => {
  const channel = parseNiche(channelForm({ name: 'Sains Ringkas', handle: '@@sains.ringkas', description: about, platforms: ['2', '1', '2'] }));
  assert.equal(channel.handle, '@sains.ringkas');
  assert.deepEqual(channel.presetIds, [2, 1]);
  assert.equal(parseNiche(channelForm({ name: 'Sains Ringkas', handle: '', description: about, platforms: '1' })).handle, null);
  assert.throws(() => parseNiche(channelForm({ name: 'Sains', handle: 'sains ringkas', description: about, platforms: '1' })));
  assert.throws(() => parseNiche(channelForm({ name: 'Sains', description: 'terlalu pendek', platforms: '1' })));
  assert.throws(() => parseNiche(channelForm({ name: 'Sains', description: about })));
});

test('pasted topic lists lose blank lines, list markers and repeats, but keep leading years', () => {
  const topics = parseTopics('- Kenapa langit senja oranye\n\n2. Turbin angin terbesar\n2010 erupsi Merapi\n* Kenapa langit senja oranye\n  ');
  assert.deepEqual(topics, ['Kenapa langit senja oranye', 'Turbin angin terbesar', '2010 erupsi Merapi']);
  assert.throws(() => parseTopics('\n \n'));
  assert.throws(() => parseTopics(Array.from({ length: 51 }, (_, i) => `Topik nomor ${i}`).join('\n')));
});
