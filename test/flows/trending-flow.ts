// Integration flow: trending fetch against a mock SerpAPI and a mock classifying model,
// on a fresh database in an isolated data folder (env set by test/integration.test.ts).
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { get, all } from '../../src/internal/shared/db.ts';
import { getSettings, saveSettings } from '../../src/internal/modules/settings/repository.ts';
import { insertNiche, saveTrendKeyword, findTopic } from '../../src/internal/modules/niches/repository.ts';
import { addProvider, saveSecret } from '../../src/internal/modules/providers/service.ts';
import { saveRoute } from '../../src/internal/modules/providers/repository.ts';
import { fetchTrending, monthCredits, saveTrendAsTopic } from '../../src/internal/modules/trending/service.ts';
import { listTrends } from '../../src/internal/modules/trending/repository.ts';
import { createMusicVideo } from '../../src/internal/modules/videos/service.ts';
import { findSong, findVideo } from '../../src/internal/modules/videos/repository.ts';
import { run } from '../../src/internal/shared/db.ts';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../../src/internal/shared/config.ts';

const listen = (server: Server) =>
  new Promise<string>((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`))
  );

const serpCalls: { engine: string | null; q: string | null; chart: string | null }[] = [];
const discover = (videoDescription: string, musicTitle: string, musicId: string, tags: string[]) => ({
  video_results: [
    {
      id: '1',
      position: 1,
      link: 'https://www.tiktok.com/@a/video/1',
      description: videoDescription,
      duration: 12,
      plays: 12000,
      author: { username: 'a', nickname: 'A' },
      music: { id: musicId, title: musicTitle, author: 'Artis', link: `https://www.tiktok.com/music/${musicId}`, duration: 30 },
      hashtags: tags.map((name) => ({ name, link: `https://www.tiktok.com/tag/${name}` }))
    },
    {
      id: '2',
      position: 2,
      link: 'https://www.tiktok.com/@b/video/2',
      description: 'Video kedua tanpa topik channel #fyp',
      duration: 8,
      plays: 400,
      author: { username: 'b', nickname: 'B' },
      music: { id: musicId, title: musicTitle, author: 'Artis' },
      hashtags: [{ name: 'fyp' }]
    }
  ]
});

const serpServer = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://mock');
  const engine = url.searchParams.get('engine');
  const q = url.searchParams.get('q');
  const chart = url.searchParams.get('chart');
  serpCalls.push({ engine, q, chart });
  let body: unknown = { error: 'unexpected request' };
  if (engine === 'tiktok_discover' && q === 'tiktok trends')
    body = discover('Drag bike 201 meter #otomotif', 'Lagu Tren', 'm1', ['otomotif']);
  else if (engine === 'tiktok_discover' && q === 'modifikasi motor')
    body = discover('Modifikasi motor custom #otomotif', 'Lagu Motor', 'm2', ['otomotif']);
  else if (engine === 'youtube_charts' && chart === 'shorts_songs') {
    body = {
      chart_results: [
        {
          position: 1,
          title: 'Shorts Song A',
          artists: [{ name: 'Singer A' }],
          views: 12000,
          video_id: 'v1',
          link: 'https://www.youtube.com/watch?v=v1'
        },
        {
          position: 2,
          title: 'Shorts Song B',
          artists: [{ name: 'Singer B' }],
          views: 8000,
          video_id: 'v2',
          link: 'https://www.youtube.com/watch?v=v2'
        }
      ]
    };
  }
  res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body));
});

let nicheMotorId = 0;
const llmCalls: unknown[] = [];
const llmServer = createServer(async (req, res) => {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  const body = JSON.parse(raw) as { messages: { role: string; content: string }[] };
  llmCalls.push(body);
  const items = JSON.parse(body.messages.find((message) => message.role === 'user')?.content ?? '[]') as { id: number; text: string }[];
  const mapping = { items: items.map((item) => ({ id: item.id, nicheId: /motor|drag/i.test(item.text) ? nicheMotorId : null })) };
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: JSON.stringify(mapping) } }] })}\n\n`);
  res.write(
    `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 20, completion_tokens: 10 } })}\n\n`
  );
  res.write('data: [DONE]\n\n');
  res.end();
});

let exitCode = 0;
let serpServerUp = false;
try {
  const serpUrl = await listen(serpServer);
  serpServerUp = true;
  const llmUrl = await listen(llmServer);

  saveSettings({ ...getSettings(), trending_auto: true, trending_hour: 0, trending_region: 'id', serpapi_budget: 250 });
  nicheMotorId = insertNiche({
    name: 'Otomotif',
    handle: null,
    description: 'Channel otomotif dan modifikasi motor untuk penonton Indonesia.',
    audience: null,
    presetIds: [1],
    illustration_only: false
  });
  saveTrendKeyword(nicheMotorId, 'modifikasi motor');
  const nicheEmpty = insertNiche({
    name: 'Sains',
    handle: null,
    description: 'Channel sains sederhana sehari-hari.',
    audience: null,
    presetIds: [1],
    illustration_only: false
  });
  saveTrendKeyword(nicheEmpty, null);

  const serpForm = new FormData();
  serpForm.set('kind', 'web_search');
  serpForm.set('protocol', 'serpapi');
  serpForm.set('label', 'mock-serp');
  serpForm.set('baseUrl', serpUrl);
  serpForm.set('model', '');
  serpForm.set('voice', '');
  const serpId = addProvider(serpForm);
  saveSecret(serpId, 'mock-serp-key');
  saveRoute({ task: 'web_search', provider_id: serpId, fallback_provider_id: null });

  const llmForm = new FormData();
  llmForm.set('kind', 'agent');
  llmForm.set('protocol', 'openai');
  llmForm.set('label', 'mock-llm');
  llmForm.set('baseUrl', `${llmUrl}/v1`);
  llmForm.set('model', 'mock');
  llmForm.set('voice', '');
  const llmId = addProvider(llmForm);
  saveSecret(llmId, 'mock-llm-key');
  saveRoute({ task: 'agent', provider_id: llmId, fallback_provider_id: null });

  const summary = await fetchTrending({ force: true });
  assert.equal(summary.queries, 3, `queries: ${JSON.stringify(summary)}`);
  assert.equal(summary.credits, 3);
  assert.equal(summary.classified, 1, `classified: ${JSON.stringify(summary)}`);
  assert.equal(serpCalls.length, 3);
  assert.deepEqual(serpCalls.map((c) => `${c.engine}:${c.chart ?? c.q}`).sort(), [
    'tiktok_discover:modifikasi motor',
    'tiktok_discover:tiktok trends',
    'youtube_charts:shorts_songs'
  ]);
  assert.equal(monthCredits(), 3);
  assert.equal(get<{ n: number }>('SELECT COUNT(*) AS n FROM serpapi_calls')?.n, 3);
  assert.equal(llmCalls.length, 1, 'classification uses one model call for the whole list');

  const date = summary.runDate;
  const rows = listTrends({ date });
  assert.equal(rows.length, summary.items);
  assert.equal(rows.filter((row) => row.platform === 'youtube' && row.kind === 'song').length, 2);
  const generalVideo = rows.find((row) => row.platform === 'tiktok' && row.kind === 'video' && /Drag bike/.test(row.title));
  assert.ok(generalVideo, 'general TikTok video stored');
  assert.equal(generalVideo?.channel_id, nicheMotorId, 'classified drag video belongs to the motorbike channel');
  const unrelatedVideo = rows.find((row) => row.kind === 'video' && /Video kedua/.test(row.title));
  assert.equal(unrelatedVideo?.channel_id, null);
  const channelVideos = listTrends({ date, channelId: nicheMotorId, kind: 'video' });
  assert.ok(channelVideos.length >= 1 && channelVideos.every((row) => row.channel_id === nicheMotorId));
  assert.ok(listTrends({ date, platform: 'youtube' }).every((row) => row.platform === 'youtube'));

  const again = await fetchTrending();
  assert.equal(again.skipped, 'today');
  assert.equal(serpCalls.length, 3, 'same-day fetch does not call SerpAPI again');

  assert.ok(generalVideo);
  const saved = saveTrendAsTopic(generalVideo.id);
  const topicRow = findTopic(saved.topicId);
  assert.equal(topicRow?.status, 'inbox');
  assert.equal(topicRow?.source_url, generalVideo.link);
  assert.equal(topicRow?.niche_id, nicheMotorId);
  const afterSave = listTrends({ date }).find((row) => row.id === generalVideo.id);
  assert.ok(afterSave?.used_at, 'saved trend is marked used');

  const youtubeSong = listTrends({ date, platform: 'youtube', kind: 'song' })[0];
  assert.ok(youtubeSong);
  const styleId = Number(
    run("INSERT INTO styles (slug, name, category, uses, needs) VALUES ('flow-style', 'Flow Style', 'Uji', '[]', '[]')").lastInsertRowid
  );
  fs.mkdirSync(path.join(config.dataDir, 'styles', String(styleId), 'v1'), { recursive: true });
  fs.writeFileSync(
    path.join(config.dataDir, 'styles', String(styleId), 'v1', 'STYLE.md'),
    '# Flow Style\n\nA flat, bold vector direction with high-contrast shapes and clean type.\n'
  );
  run(
    'INSERT INTO style_versions (style_id, version_no, content_ref, content_hash, is_active) VALUES (?, 1, ?, ?, 1)',
    styleId,
    `styles/${styleId}/v1/STYLE.md`,
    'flow'
  );
  const musicVideoId = await createMusicVideo({
    song: youtubeSong.title,
    artist: youtubeSong.author ?? 'Artis',
    topic: 'dari trending',
    mood: null,
    duration: 20,
    styleId,
    presetId: 1,
    nicheId: null,
    syncBeats: false,
    watermark: false,
    reviewMode: false,
    photoSource: 'web',
    photos: [],
    sourceLink: youtubeSong.link,
    file: null
  });
  const musicVideo = findVideo(musicVideoId);
  const musicSong = findSong(musicVideoId);
  assert.equal(musicVideo?.kind, 'music');
  assert.equal(musicSong?.title, 'Shorts Song A');
  assert.equal(musicSong?.duration_s, 20);
  assert.equal(musicSong?.file, null);
  assert.equal(musicSong?.source_link, youtubeSong.link);

  saveSettings({ ...getSettings(), serpapi_budget: 3 });
  const over = await fetchTrending({ force: true });
  assert.equal(over.skipped, 'budget');
  assert.equal(serpCalls.length, 3, 'budget stops all further calls');

  console.log(`FLOW_RESULT ${JSON.stringify({ ok: true, items: summary.items, rows: rows.length })}`);
} catch (error) {
  console.error(error);
  exitCode = 1;
} finally {
  if (serpServerUp) serpServer.close();
  llmServer.close();
}
process.exit(exitCode);
