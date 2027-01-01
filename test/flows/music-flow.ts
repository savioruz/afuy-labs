// Integration flow: a music short from a generated click track through the real pipeline
// (analysis, plan, preview stills, render, picture-only finalize) on an isolated data folder.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { config, jobDir } from '../../src/internal/shared/config.ts';
import { get, run } from '../../src/internal/shared/db.ts';
import { saveSettings, getSettings } from '../../src/internal/modules/settings/repository.ts';
import { addProvider, saveSecret } from '../../src/internal/modules/providers/service.ts';
import { saveRoute } from '../../src/internal/modules/providers/repository.ts';
import { createMusicVideo } from '../../src/internal/modules/videos/service.ts';
import { findSong, findVideo } from '../../src/internal/modules/videos/repository.ts';
import { claimNext, finishJob, listStages } from '../../src/internal/modules/jobs/repository.ts';
import { runPipeline } from '../../src/internal/modules/production/service.ts';
import { listAssets } from '../../src/internal/modules/videos/repository.ts';

/** A mono 16-bit PCM click track at the given tempo. */
function clickWav(bpm: number, seconds: number): Buffer {
  const rate = 44100;
  const total = Math.floor(rate * seconds);
  const data = Buffer.alloc(total * 2);
  const period = 60 / bpm;
  for (let i = 0; i < total; i += 1) {
    const t = i / rate;
    const since = t % period;
    const amp = since < 0.05 ? 0.8 * Math.exp(-since * 60) * Math.sin(2 * Math.PI * 880 * since) : 0;
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, amp)) * 32767), i * 2);
  }
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVE', 8);
  head.write('fmt ', 12);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

const dummyProvider = (kind: 'agent' | 'tts', label: string) => {
  const form = new FormData();
  form.set('kind', kind);
  form.set('protocol', 'openai');
  form.set('label', label);
  form.set('baseUrl', 'http://127.0.0.1:9/v1');
  form.set('model', 'mock');
  form.set('voice', '');
  const id = addProvider(form);
  saveSecret(id, 'mock-key');
  saveRoute({ task: kind, provider_id: id, fallback_provider_id: null });
};

let exitCode = 0;
try {
  saveSettings({ ...getSettings(), review_mode: false, subagents: 1, render_workers: 2, music_max_duration: 4 });
  const styleId = Number(
    run("INSERT INTO styles (slug, name, category, uses, needs) VALUES ('flow-style', 'Flow Style', 'Uji', '[]', '[]')").lastInsertRowid
  );
  fs.mkdirSync(path.join(config.dataDir, 'styles', String(styleId), 'v1'), { recursive: true });
  fs.writeFileSync(
    path.join(config.dataDir, 'styles', String(styleId), 'v1', 'STYLE.md'),
    '# Flow Style\n\nA flat, bold vector direction with high-contrast shapes, dark ground and one warm accent colour.\n'
  );
  run(
    'INSERT INTO style_versions (style_id, version_no, content_ref, content_hash, is_active) VALUES (?, 1, ?, ?, 1)',
    styleId,
    `styles/${styleId}/v1/STYLE.md`,
    'flow'
  );
  dummyProvider('agent', 'mock-agent');
  dummyProvider('tts', 'mock-tts');

  // 8 s click track at 120 BPM, capped to 4 s by music_max_duration.
  const wav = clickWav(120, 8);
  const file = new File([new Uint8Array(wav)], 'klik.wav', { type: 'audio/wav' });
  const videoId = await createMusicVideo({
    song: 'Klik Uji',
    artist: 'Mesin',
    topic: 'uji alur musik',
    mood: 'energetic',
    duration: null,
    styleId,
    presetId: 1,
    nicheId: null,
    syncBeats: true,
    watermark: false,
    reviewMode: false,
    photoSource: 'web',
    photos: [],
    sourceLink: null,
    file
  });
  const video = findVideo(videoId);
  const song = findSong(videoId);
  assert.ok(video && song);
  assert.equal(video.kind, 'music');
  assert.equal(video.settings.duration_s, 4, 'song length capped by music_max_duration');
  assert.ok(song.bpm !== null && Math.abs(song.bpm - 120) <= 2, `bpm ${song.bpm}`);
  assert.equal(song.sync_beats, 1);
  assert.ok(song.file && fs.existsSync(path.join(config.dataDir, song.file)), 'song file kept for analysis and preview');
  assert.ok(song.song_duration_s !== null && Math.abs(song.song_duration_s - 8) < 0.2);

  // Without a file: manual duration, no beat grid, no stored audio.
  const plainId = await createMusicVideo({
    song: 'Lagu Manual',
    artist: 'Artis',
    topic: null,
    mood: null,
    duration: 12,
    styleId,
    presetId: 1,
    nicheId: null,
    syncBeats: true,
    watermark: false,
    reviewMode: false,
    photoSource: 'web',
    photos: [],
    sourceLink: null,
    file: null
  });
  const plainSong = findSong(plainId);
  assert.equal(plainSong?.file, null);
  assert.equal(plainSong?.duration_s, 12);
  assert.equal(plainSong?.sync_beats, 0, 'beat sync needs a file');
  run('DELETE FROM jobs WHERE video_id = ?', plainId);

  // Walk the job the way the worker does: once the plan, art file and scene exist, the
  // pipeline needs no model calls.
  const job = claimNext();
  assert.ok(job && job.video_id === videoId, 'music job queued');
  const dir = jobDir(job.id);
  const grid = 60 / (song.bpm ?? 120);
  const units = Math.round((video.settings.duration_s ?? 4) / grid);
  const plan = {
    look: 'A bold flat test direction with one bright circle on a deep blue field and clean type.',
    transition: 'dissolve',
    mood: 'energetic, determined',
    images: [],
    scenes: [
      {
        id: 'pulse',
        beats: units,
        beat: 'A pulse grows and settles on every beat.',
        picture: 'A bright circle in the middle over a blue field.',
        motion: 'The circle pulses with each beat and drifts slowly.',
        onScreen: ['UJI'],
        images: []
      }
    ],
    sources: []
  };
  fs.mkdirSync(path.join(dir, 'src/scenes'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'plan.json'), JSON.stringify(plan));
  fs.writeFileSync(path.join(dir, 'author-state.json'), JSON.stringify({ pending: null, art: true, scenes: ['pulse'] }));
  fs.writeFileSync(path.join(dir, 'src/art.js'), "export const palette = { bg: '#1e3a8a', text: '#ffffff' };\n");
  fs.writeFileSync(
    path.join(dir, 'src/scenes/pulse.js'),
    `export function draw(s) {
  s.g.fillStyle = '#1e3a8a';
  s.g.fillRect(0, 0, s.W, s.H);
  const phase = s.beatLen ? ((s.t % s.beatLen) / s.beatLen) : 0;
  const radius = 220 + 110 * (1 - phase) + 40 * Math.sin(s.t * 1.7);
  s.g.fillStyle = '#facc15';
  s.g.beginPath();
  s.g.arc(s.W / 2, s.H / 2, radius, 0, Math.PI * 2);
  s.g.fill();
  s.text('UJI', s.W / 2, 280, { size: 84, weight: 700, align: 'center', color: '#ffffff' });
}
`
  );

  const outcome = await runPipeline(job);
  assert.equal(outcome, 'done');
  finishJob(job.id);
  const stages = listStages(job.id).map((stage) => `${stage.name}:${stage.status}`);
  assert.ok(
    stages.every((stage) => stage.endsWith(':done')),
    stages.join(' ')
  );

  const done = findVideo(videoId);
  assert.equal(done?.status, 'ready_for_review');
  const final = path.join(config.dataDir, 'videos', String(videoId), 'final.mp4');
  assert.ok(fs.existsSync(final), 'final MP4 written');
  const streams = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', final], { encoding: 'utf8' })
    .stdout.trim()
    .split('\n')
    .filter(Boolean);
  assert.deepEqual(streams, ['video'], 'music final has no audio stream');
  const duration = Number(
    spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', final], { encoding: 'utf8' }).stdout.trim()
  );
  assert.ok(Math.abs(duration - 4) < 0.4, `final duration ${duration}`);
  const assets = listAssets(videoId)
    .map((asset) => asset.kind)
    .sort();
  assert.deepEqual(assets, ['final', 'poster'], 'only picture assets, no narration');
  const previews = fs.readdirSync(path.join(dir, 'preview')).filter((name) => name.endsWith('.jpg'));
  assert.ok(previews.length >= 2, `previews: ${previews.join(', ')}`);
  const timing = fs.readFileSync(path.join(dir, 'timing.js'), 'utf8');
  assert.match(timing, /export const BPM = 1[12][0-9]/);
  assert.match(timing, /export const UNIT_S = /);
  assert.equal(get<{ n: number }>('SELECT COUNT(*) AS n FROM jobs WHERE video_id = ?', videoId)?.n, 1);

  console.log(`FLOW_RESULT ${JSON.stringify({ ok: true, videoId, bpm: song.bpm, duration, previews: previews.length })}`);
} catch (error) {
  console.error(error);
  exitCode = 1;
}
process.exit(exitCode);
