// Narration decides the film length: one TTS clip per spoken line, then the picture is
// rendered for as long as the audio runs. Per-line files make a failed line retryable.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { AppError, messageOf } from '../../shared/errors.ts';
import { t } from '../../shared/i18n.ts';
import { parseJson } from '../../shared/json.ts';
import { mediaDuration, runTool } from '../render/service.ts';
import type { TimedLine, Timeline } from '../timeline/model.ts';
import { layOut, readNarration, writeTiming } from '../timeline/service.ts';
import type { AudioProvider, CachedClip, VoiceInput, VoiceResult } from './model.ts';
import { composeMusic, synthesize } from './repository.ts';

const SAMPLE_RATE = 24000;

/** Voice every line, lay the lines out on the film's clock and mix them with the score. */
export async function prepareVoice({
  projectDir,
  provider,
  voice,
  hintSeconds,
  tailSeconds,
  music,
  musicVolumeDb,
  log,
  shouldAbort = () => false
}: VoiceInput): Promise<VoiceResult> {
  const lines = readNarration(projectDir);
  if (!lines.length) throw new AppError('errors.audio.noNarration');
  const voiceDir = path.join(projectDir, 'voice');
  fs.mkdirSync(voiceDir, { recursive: true });
  const manifestPath = path.join(voiceDir, 'manifest.json');
  const manifest = fs.existsSync(manifestPath) ? parseJson<Record<string, CachedClip>>(fs.readFileSync(manifestPath, 'utf8'), {}) : {};

  let synthChars = 0;
  const clips = [];
  for (const [index, line] of lines.entries()) {
    if (shouldAbort()) throw new AppError('errors.llm.cancelled');
    const hash = crypto
      .createHash('sha256')
      .update(`${voice ?? ''}\n${line.text}`)
      .digest('hex')
      .slice(0, 16);
    let cached: CachedClip | undefined = manifest[line.id];
    if (cached?.hash !== hash || !fs.existsSync(path.join(voiceDir, cached.file))) {
      log(t('logs.audio.tts', { index: index + 1, total: lines.length, text: line.text.slice(0, 70) }));
      cached = { hash, file: `${line.id}.mp3` };
      fs.writeFileSync(path.join(voiceDir, cached.file), await synthesize(provider, line.text, voice));
      synthChars += line.text.length;
    }
    const file = path.join(voiceDir, cached.file);
    const seconds = mediaDuration(file);
    if (!seconds) throw new AppError('errors.audio.ttsNoDuration', { id: line.id });
    cached.pauses ??= await detectPauses(file);
    manifest[line.id] = cached;
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    clips.push({ ...line, file, seconds, pauses: cached.pauses });
  }

  const timeline = layOut(clips, hintSeconds, tailSeconds);
  log(t('logs.audio.finalDuration', { seconds: timeline.duration.toFixed(1), lines: clips.length, hint: hintSeconds }));

  const outDir = path.join(projectDir, 'out');
  fs.mkdirSync(outDir, { recursive: true });
  const mixPath = path.join(outDir, 'mix.wav');
  await mixNarration({ timeline, files: clips.map((clip) => clip.file), music, musicVolumeDb, mixPath, log, shouldAbort });
  fs.writeFileSync(path.join(outDir, 'narration.srt'), toSrt(timeline.lines));
  fs.writeFileSync(path.join(outDir, 'timeline.json'), JSON.stringify(timeline, null, 2));
  writeTiming(projectDir, timeline);
  return { timeline, mixPath, synthChars };
}

/** Silences inside a clip, in seconds from its start: captions change where the voice pauses. */
async function detectPauses(file: string): Promise<[number, number][]> {
  // -40 dB is generous because TTS breaths sit well above the noise floor.
  const { out } = await runTool({
    cmd: 'ffmpeg',
    args: ['-hide_banner', '-nostats', '-i', file, '-af', 'silencedetect=noise=-40dB:d=0.18', '-f', 'null', '-']
  });
  const ends = [...out.matchAll(/silence_end: ([\d.]+)/g)].map((match) => Number(match[1]));
  return [...out.matchAll(/silence_start: (-?[\d.]+)/g)].flatMap((match, index): [number, number][] => {
    const start = Math.max(0, Number(match[1]));
    return ends[index] > start + 0.05 ? [[start, ends[index]]] : [];
  });
}

interface MixInput extends Pick<VoiceInput, 'music' | 'musicVolumeDb' | 'log' | 'shouldAbort'> {
  timeline: Timeline;
  files: string[];
  mixPath: string;
}

async function mixNarration({ timeline: { duration, lines }, files, music, musicVolumeDb, mixPath, log, shouldAbort }: MixInput) {
  const length = duration.toFixed(3);
  const mono = `aresample=${SAMPLE_RATE},aformat=sample_fmts=fltp:channel_layouts=mono`;
  const inputs = ['-f', 'lavfi', '-i', `anullsrc=r=${SAMPLE_RATE}:cl=mono:d=${length}`, ...files.flatMap((file) => ['-i', file])];
  const filters = lines.map((line, index) => `[${index + 1}:a]${mono},adelay=${Math.round(line.start * 1000)}[v${index}]`);
  filters.push(`[0:a]${lines.map((_, index) => `[v${index}]`).join('')}amix=inputs=${lines.length + 1}:duration=first:normalize=0[voice]`);
  if (music) {
    inputs.push('-stream_loop', '-1', '-i', music);
    const fade = Math.max(0, duration - 1.6).toFixed(3);
    filters.push(`[${files.length + 1}:a]${mono},volume=${musicVolumeDb}dB,atrim=0:${length},afade=t=out:st=${fade}:d=1.6[score]`);
    filters.push('[voice][score]amix=inputs=2:duration=first:normalize=0[mix]');
  }
  const temp = `${mixPath}.tmp.wav`;
  const { code } = await runTool({
    cmd: 'ffmpeg',
    args: [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      ...inputs,
      '-filter_complex',
      filters.join(';'),
      '-map',
      music ? '[mix]' : '[voice]',
      '-t',
      length,
      '-c:a',
      'pcm_s16le',
      temp
    ],
    onLine: (line) => log(`ffmpeg · ${line}`),
    shouldAbort
  });
  if (code !== 0) throw new AppError('errors.audio.mixFailed');
  fs.renameSync(temp, mixPath);
}

/** A generated score, or null: a film without music is still a film, so failure is only logged. */
export async function generateMusic({
  provider,
  prompt,
  seconds,
  out,
  log
}: {
  provider: AudioProvider;
  prompt: string;
  seconds: number;
  out: string;
  log: (line: string) => void;
}): Promise<string | null> {
  const raw = `${out}.raw.mp3`;
  try {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(raw, await composeMusic(provider, prompt, seconds));
    // The model fades in and out; looping the raw file would put silence under the voice.
    const trim = 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.15';
    const { code } = await runTool({
      cmd: 'ffmpeg',
      args: [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        raw,
        '-af',
        `${trim},areverse,${trim},areverse`,
        '-ac',
        '2',
        '-ar',
        '44100',
        out
      ],
      timeoutMs: 120_000
    });
    if (code !== 0 || !mediaDuration(out)) throw new AppError('errors.audio.musicBad');
    log(t('logs.audio.music', { seconds: mediaDuration(out)?.toFixed(0) ?? '' }));
    return out;
  } catch (error) {
    log(t('logs.audio.musicSkipped', { reason: messageOf(error) }));
    return null;
  } finally {
    fs.rmSync(raw, { force: true });
  }
}

function toSrt(lines: TimedLine[]): string {
  const stamp = (seconds: number) => new Date(Math.round(seconds * 1000)).toISOString().slice(11, 23).replace('.', ',');
  return lines.map((line, index) => `${index + 1}\n${stamp(line.start)} --> ${stamp(line.end)}\n${line.text}\n`).join('\n');
}
