// Production pipeline. Stages resume: a completed stage is skipped, its artifacts stay in
// the job workspace, and only the failed step runs again.
import fs from 'node:fs';
import path from 'node:path';
import { config, jobDir, toDataRef, videoDir } from '../../shared/config.ts';
import { AppError } from '../../shared/errors.ts';
import { setServerLocale, t } from '../../shared/i18n.ts';
import { parseJson } from '../../shared/json.ts';
import { musicPrompt } from '../audio/prompt.ts';
import { usableVoice } from '../audio/repository.ts';
import { generateMusic, prepareVoice } from '../audio/service.ts';
import { readPlan } from '../authoring/repository.ts';
import { authorFilm, startProject } from '../authoring/service.ts';
import { scheduleScenes } from '../authoring/runtime/schedule.js';
import { writeCaptions } from '../captions/service.ts';
import type { Job } from '../jobs/model.ts';
import { addCost, appendLog, doneStages, findStats, finishStage, isCancelled, listEarlierJobIds, markAwaitingReview, mergeStats, setJobPayload, setJobStage, startStage } from '../jobs/repository.ts';
import type { ChannelBrief } from '../niches/model.ts';
import { channelBrief } from '../niches/service.ts';
import { estimateCost, providerFor, requireProviderFor, webProviderFor } from '../providers/service.ts';
import type { ToolHooks } from '../render/model.ts';
import { mux, renderStills, renderVideo } from '../render/service.ts';
import { webUsage } from '../research/repository.ts';
import type { StudioSettings } from '../settings/model.ts';
import { getSettings } from '../settings/repository.ts';
import { versionContent } from '../styles/service.ts';
import type { Timeline } from '../timeline/model.ts';
import { estimateTimeline, readNarration, tailSeconds } from '../timeline/service.ts';
import { assertPreflight, toolchainRecord } from '../toolchain/service.ts';
import type { Video, VideoAsset } from '../videos/model.ts';
import { findVideo, listVideoPhotos, saveOutput, saveVideoSettings, setVideoStatus } from '../videos/repository.ts';
import { listPreviews } from '../videos/service.ts';
import { STAGES, type PipelineOutcome, type Stage, type StageResult } from './model.ts';

/** Styles with flat or hard-edged colour, where film grain looks like a defect. */
const NO_GRAIN = /pixel|vector|1-bit|halftone|plotter/i;

interface Production {
  job: Job;
  video: Video;
  settings: StudioSettings;
  workspace: string;
  size: { width: number; height: number };
  fps: number;
  /** The channel the video is made for; it also puts the end card in the film. */
  channel: ChannelBrief | null;
  log: (line: string) => void;
  hooks: Required<ToolHooks>;
}

/** Run a job from its first unfinished stage. Throws when a stage fails. */
export async function runPipeline(job: Job): Promise<PipelineOutcome> {
  const video = job.video_id === null ? null : findVideo(job.video_id);
  if (!video) throw new AppError('errors.video.invalid');
  const settings = getSettings();
  setServerLocale(settings.ui_language);
  const log = (line: string) => appendLog(job.id, line);
  const production: Production = {
    job,
    video,
    settings,
    workspace: jobDir(job.id),
    size: { width: video.width ?? 1080, height: video.height ?? 1920 },
    fps: video.fps ?? 30,
    channel: video.niche_id ? channelBrief(video.niche_id) : null,
    log,
    hooks: { onLine: log, shouldAbort: () => isCancelled(job.id) }
  };
  fs.mkdirSync(path.join(production.workspace, 'out'), { recursive: true });
  const completed = doneStages(job.id);

  for (const stage of STAGES) {
    if (completed.has(stage)) {
      log(t('logs.skipStage', { stage }));
      continue;
    }
    if (isCancelled(job.id)) return 'cancelled';
    setJobStage(job.id, stage);
    const stageId = startStage(job.id, stage);
    const started = Date.now();
    log(t('logs.stage', { stage }));
    try {
      const { artifact, paused } = await RUN[stage](production);
      finishStage(stageId, 'done', artifact, Date.now() - started);
      if (paused) return 'paused';
    } catch (error) {
      finishStage(stageId, 'failed', null, Date.now() - started);
      throw error;
    }
  }
  return 'done';
}

const RUN: Record<Stage, (production: Production) => Promise<StageResult>> = {
  async preflight({ job, video, workspace, log }) {
    assertPreflight();
    const toolchain = toolchainRecord();
    fs.writeFileSync(path.join(workspace, 'toolchain.json'), JSON.stringify(toolchain, null, 2));
    setJobPayload(job.id, { ...parseJson(job.payload, {}), toolchain });
    log(t('logs.toolchain', { commit: toolchain.commit ?? '?', versions: Object.values(toolchain.versions).join(' · ') }));
    requireProviderFor('agent');
    requireProviderFor('tts');
    if (video.requires_image_gen) requireProviderFor('image_gen');
    return { artifact: toolchain.commit };
  },

  async prepare({ job, video, workspace, log }) {
    fs.writeFileSync(path.join(workspace, 'STYLE.md'), versionContent(video));
    const { feedback } = parseJson<{ feedback?: string }>(job.payload, {});
    const previous = previousProject(video.id, job.id);
    // A project from before the planner has no record of which note it already reflects.
    const planned = previous !== null && readPlan(previous) !== null;
    startProject(workspace, previous, feedback ?? (planned ? null : video.settings.feedback));
    log(previous ? t('logs.resumeFromJob', { job: path.basename(previous) }) : t('logs.workspace', { workspace }));
    return { artifact: 'STYLE.md' };
  },

  async author({ job, video, settings, workspace, size, channel, log, hooks }) {
    const agent = requireProviderFor('agent');
    const web = { search: webProviderFor('web_search'), fetch: webProviderFor('web_fetch') };
    const images = { search: webProviderFor('image_search'), generator: providerFor('image_gen') };
    log(t('logs.agent', { label: agent.label, model: agent.model, search: images.search?.label ?? t('logs.webPages'), generator: images.generator?.label ?? t('logs.none') }));
    const started = Date.now();
    const spentBefore = webUsage.usd;
    const total = { in: 0, out: 0 };
    try {
      const result = await authorFilm({
        projectDir: workspace,
        title: video.title,
        brief: video.brief,
        language: video.settings.language,
        durationS: video.settings.duration_s,
        size,
        style: { name: video.style_name, content: versionContent(video) },
        captions: settings.captions_mode === 'burn',
        subagents: settings.subagents,
        channel,
        watermark: video.settings.watermark,
        photos: listVideoPhotos(video.id).map((photo) => ({ file: path.join(config.dataDir, photo.path), caption: photo.caption ?? '' })),
        photoSource: video.settings.photo_source ?? 'web',
        agent,
        web,
        images,
        log,
        shouldAbort: hooks.shouldAbort,
        onUsage: (usage) => {
          total.in += usage.in;
          total.out += usage.out;
          const stats = findStats(job.id);
          mergeStats(job.id, { tokens_in: (stats?.tokens_in ?? 0) + usage.in, tokens_out: (stats?.tokens_out ?? 0) + usage.out });
          addCost(job.id, estimateCost(agent, { tokensIn: usage.in, tokensOut: usage.out }));
        }
      });
      mergeStats(job.id, { images: result.images });
      log(t('logs.authorDone', { scenes: result.scenes, images: result.images, seconds: ((Date.now() - started) / 1000).toFixed(0), tokensIn: total.in, tokensOut: total.out }));
    } finally {
      addCost(job.id, webUsage.usd - spentBefore);
    }
    return { artifact: 'plan.json' };
  },

  async preview({ job, video, settings, workspace, size, channel, log, hooks }) {
    const outDir = path.join(workspace, 'preview');
    fs.rmSync(outDir, { recursive: true, force: true });
    await renderStills({ projectDir: workspace, times: previewTimes(workspace, video.settings.duration_s, channel !== null), outDir, ...size, ...hooks });
    log(t('logs.preview', { n: listPreviews(outDir).length }));
    if (!settings.review_mode || !video.settings.review_mode) return { artifact: 'preview' };
    markAwaitingReview(job.id, 'preview');
    setVideoStatus(video.id, 'awaiting_review');
    log(t('logs.reviewWaiting'));
    return { artifact: 'preview', paused: true };
  },

  async voice({ job, video, settings, workspace, channel, log, hooks }) {
    const provider = requireProviderFor('tts');
    const voice = usableVoice(video.settings.voice, provider.protocol);
    if (voice !== video.settings.voice) log(t('logs.voiceSwitch', { voice: video.settings.voice ?? '', provider: provider.label }));
    const { timeline, mixPath, synthChars } = await prepareVoice({
      projectDir: workspace,
      provider,
      voice,
      hintSeconds: video.settings.duration_s,
      tailSeconds: tailSeconds(channel !== null),
      music: await score({ video, settings, workspace, log }),
      musicVolumeDb: settings.music_volume_db,
      log,
      shouldAbort: hooks.shouldAbort
    });
    writeCaptions(workspace, settings.captions_mode === 'burn' ? timeline.lines : []);
    mergeStats(job.id, { tts_chars: (findStats(job.id)?.tts_chars ?? 0) + synthChars });
    addCost(job.id, estimateCost(provider, { units: synthChars / 1000 }));
    saveVideoSettings(video.id, { ...video.settings, actual_duration: timeline.duration });
    return { artifact: toDataRef(mixPath) };
  },

  async render({ job, settings, workspace, size, fps, log, hooks }) {
    const out = path.join(workspace, 'out', 'picture.mp4');
    const { ms, cpu, memMb } = await renderVideo({ projectDir: workspace, out, ...size, fps, workers: settings.render_workers, ...hooks });
    mergeStats(job.id, { render_ms: ms, cpu, mem_mb: memMb });
    log(t('logs.render', { seconds: (ms / 1000).toFixed(1), cpu: cpu ?? '?', mem: memMb ?? '?' }));
    return { artifact: toDataRef(out) };
  },

  async mux({ video, workspace, fps, hooks }) {
    const out = path.join(workspace, 'out', 'final.mp4');
    await mux({ video: path.join(workspace, 'out', 'picture.mp4'), mix: path.join(workspace, 'out', 'mix.wav'), out, fps, grain: NO_GRAIN.test(video.style_slug) ? 0 : 2, ...hooks });
    return { artifact: toDataRef(out) };
  },

  async finalize({ job, video, workspace, log }) {
    const dir = videoDir(video.id);
    fs.mkdirSync(dir, { recursive: true });
    const final = path.join(dir, 'final.mp4');
    fs.copyFileSync(path.join(workspace, 'out', 'final.mp4'), final);
    const poster = path.join(dir, 'poster.jpg');
    const [opening] = listPreviews(path.join(workspace, 'preview'));
    if (opening) fs.copyFileSync(path.join(workspace, 'preview', opening), poster);

    const files: [VideoAsset['kind'], string][] = [
      ['final', final],
      ['poster', poster],
      ['narration', path.join(workspace, 'out', 'narration.srt')],
      ['timeline', path.join(workspace, 'out', 'timeline.json')],
      ['sources', path.join(workspace, 'sources.json')]
    ];
    saveOutput(video.id, files.filter(([, file]) => fs.existsSync(file)).map(([kind, file]) => ({ kind, path: toDataRef(file) })));
    // scripts/restore-from-artifacts.mjs rebuilds a lost database from this file.
    const stats = findStats(job.id);
    const manifest = {
      video: video.id,
      job: job.id,
      title: video.title,
      brief: video.brief,
      preset: video.preset_id,
      style: { id: video.style_id, version: video.style_version_no, name: video.style_name },
      settings: findVideo(video.id)?.settings ?? video.settings,
      stats,
      output: toDataRef(final)
    };
    fs.writeFileSync(path.join(workspace, 'manifest.json'), JSON.stringify(manifest, null, 2));
    log(t('logs.finalizeDone'));
    return { artifact: toDataRef(final) };
  }
};

/** Newest earlier workspace of this video with a plan, else the newest with a narration. */
function previousProject(videoId: number, jobId: number): string | null {
  const dirs = listEarlierJobIds(videoId, jobId).map(jobDir);
  return dirs.find((dir) => readPlan(dir) !== null) ?? dirs.find((dir) => readNarration(dir).length > 0) ?? null;
}

/** The opening frame, every scene once its entrances have settled, and the end card. */
function previewTimes(workspace: string, hintSeconds: number, credits: boolean): number[] {
  const plan = readPlan(workspace);
  if (!plan) throw new AppError('errors.authoring.noPlan');
  const { lines, duration }: Timeline = estimateTimeline(plan.narration, hintSeconds, tailSeconds(credits));
  const settled = scheduleScenes(plan.scenes, lines, duration).map(({ start, end }) => start + (end - start) * 0.65);
  return [0.5, ...settled.filter((t) => t > 1), ...(credits ? [duration - 0.4] : [])];
}

/** The uploaded score, a generated one, or none. */
async function score({ video, settings, workspace, log }: Pick<Production, 'video' | 'settings' | 'workspace' | 'log'>): Promise<string | null> {
  const uploaded = video.settings.music && path.join(config.dataDir, video.settings.music);
  if (uploaded && fs.existsSync(uploaded)) return uploaded;
  if (settings.music_mode === 'off') return null;
  const provider = requireProviderFor('tts');
  if (provider.protocol !== 'elevenlabs') {
    log(t('logs.musicSkippedAuto'));
    return null;
  }
  const seconds = video.settings.duration_s + 10;
  const prompt = musicPrompt({ styleName: video.style_name, category: video.style_category, seconds });
  return generateMusic({ provider, prompt, seconds, out: path.join(workspace, 'out', 'music.mp3'), log });
}
