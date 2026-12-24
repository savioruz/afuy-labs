import { spawn } from 'node:child_process';
import { open, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { envWithFfmpeg } from '../../shared/config.ts';
import { t } from '../../shared/i18n.ts';
import type { ToolHooks, ToolRun } from './model.ts';

const TIMEOUT_MS = 45 * 60_000;
const fields = ['input_i', 'input_tp', 'input_lra', 'input_thresh', 'target_offset'] as const;
type Measurement = Record<(typeof fields)[number], string>;

async function wavTruncated(file: string): Promise<boolean> {
  const handle = await open(file, 'r');
  try {
    const size = (await handle.stat()).size;
    const header = Buffer.alloc(12);
    if (
      (await handle.read(header, 0, 12, 0)).bytesRead < 12 ||
      header.toString('ascii', 0, 4) !== 'RIFF' ||
      header.toString('ascii', 8, 12) !== 'WAVE'
    )
      return false;
    const chunk = Buffer.alloc(8);
    for (let offset = 12; offset + 8 <= size;) {
      if ((await handle.read(chunk, 0, 8, offset)).bytesRead < 8) break;
      const length = chunk.readUInt32LE(4);
      if (chunk.toString('ascii', 0, 4) === 'data') return length !== 0 && length !== 0xffffffff && offset + 8 + length > size;
      offset += 8 + length + (length & 1);
    }
    return false;
  } finally {
    await handle.close();
  }
}

function measurement(output: string): Measurement | null {
  const json = output.match(/\{[^{}]*"input_i"[^{}]*\}/s)?.[0];
  if (!json) return null;
  try {
    const values = JSON.parse(json) as Record<string, unknown>;
    if (fields.some((key) => typeof values[key] !== 'string' || !values[key].trim() || !Number.isFinite(Number(values[key])))) return null;
    return values as Measurement;
  } catch {
    return null;
  }
}

/** Windows equivalent of the pinned mux.sh; every executable is invoked without a shell. */
export async function muxWindows({
  video,
  mix,
  out,
  fps,
  grain,
  onLine = () => {},
  shouldAbort = () => false
}: ToolHooks & { video: string; mix: string; out: string; fps: number; grain: number }): Promise<ToolRun> {
  const started = Date.now();
  const temp = `${out}.${randomUUID()}.part${path.extname(out) || '.mp4'}`;
  let log = '';
  let cancelled = false;
  const emit = (line: string) => {
    log = (log + line + '\n').slice(-120_000);
    onLine(line);
  };
  const fail = (message: string): never => {
    throw new Error(`mux.sh: ${message}`);
  };
  const run = (cmd: string, args: string[]): Promise<{ code: number; output: string }> => {
    const { promise, resolve, reject } = Promise.withResolvers<{ code: number; output: string }>();
    if (cancelled || shouldAbort()) {
      cancelled = true;
      reject(new Error(t('logs.render.cancel')));
      return promise;
    }
    const remaining = TIMEOUT_MS - (Date.now() - started);
    if (remaining <= 0) {
      reject(new Error(t('logs.render.timeout', { seconds: Math.round(TIMEOUT_MS / 1000) })));
      return promise;
    }
    const child = spawn(cmd, args, { env: envWithFfmpeg(), windowsHide: true });
    let output = '';
    let timedOut = false;
    child.stdout.on('data', (chunk: Buffer) => {
      output += chunk.toString();
    });
    child.stderr.on('data', (chunk: Buffer) => {
      output += chunk.toString();
    });
    const guard = setInterval(() => {
      if (!cancelled && shouldAbort()) {
        cancelled = true;
        child.kill();
      }
    }, 700);
    const timeout = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, remaining);
    child.on('error', (error) => {
      clearInterval(guard);
      clearTimeout(timeout);
      reject(error);
    });
    child.on('close', (code) => {
      clearInterval(guard);
      clearTimeout(timeout);
      if (cancelled) reject(new Error(t('logs.render.cancel')));
      else if (timedOut) reject(new Error(t('logs.render.timeout', { seconds: Math.round(TIMEOUT_MS / 1000) })));
      else resolve({ code: code ?? -1, output });
    });
    return promise;
  };
  const probe = async (file: string, entries: string[]) =>
    (await run('ffprobe', ['-v', 'error', ...entries, '-of', 'csv=p=0', file])).output.trim().split('\n')[0] ?? '';
  const duration = (file: string) => probe(file, ['-show_entries', 'format=duration']);
  try {
    for (const [file, label] of [
      [video, 'video'],
      [mix, 'audio']
    ] as const) {
      if (!(await stat(file).catch(() => null))?.isFile()) fail(`${label} not found: ${file}`);
    }
    if (!/^[0-9.]+$/.test(String(fps))) fail(`fps must be a number, got '${fps}'`);
    if (!/^[0-9.]+$/.test(String(grain))) fail(`grain must be a number (0 = none), got '${grain}'`);
    const color = process.env.LEMO_COLOR ?? '';
    if (color && color !== 'bt709') fail(`LEMO_COLOR must be bt709 or unset, got '${color}'`);
    let version: { code: number; output: string };
    try {
      version = await run('ffmpeg', ['-version']);
      await run('ffprobe', ['-version']);
    } catch (error) {
      if (cancelled || Date.now() - started >= TIMEOUT_MS) throw error;
      return fail("ffmpeg and ffprobe are needed (ffmpeg 7 or newer) and aren't on PATH");
    }
    const foundVersion = version.output.match(/^ffmpeg version (n?\d+)\./);
    if (foundVersion && Number(foundVersion[1].replace(/^n/, '')) < 7)
      fail(`needs ffmpeg 7 or newer, found ${foundVersion[1]}: update ffmpeg`);
    if (!(await probe(mix, ['-select_streams', 'a:0', '-show_entries', 'stream=codec_type'])))
      fail(`no audio stream in '${mix}' (is it really the mixed audio file?)`);
    let first = await run('ffmpeg', [
      '-hide_banner',
      '-nostats',
      '-progress',
      'pipe:2',
      '-i',
      mix,
      '-af',
      'loudnorm=I=-14:TP=-1.2:LRA=11:print_format=json',
      '-f',
      'null',
      '-'
    ]);
    if (first.code !== 0) fail(`ffmpeg cannot read the audio '${mix}': ${first.output.trim().split('\n').slice(-2).join('\n')}`);
    if (await wavTruncated(mix))
      fail(`the WAV file '${mix}' is cut off: its header promises more audio than the file contains (was the write interrupted?)`);
    const errors = first.output
      .split(/\r?\n/)
      .filter((line) => line.startsWith('[') && /error|invalid|corrupt|header missing|overread|truncat|incomplete/i.test(line));
    const bad = errors
      .filter(
        (line) =>
          !/Ignoring maximum wav data size|Packet corrupt \(stream = [0-9]+, dts = NOPTS\)|corrupt input packet in stream [0-9]+/.test(line)
      )
      .slice(0, 2);
    if (bad.length) fail(`the audio '${mix}' is damaged; ffmpeg reported while decoding it:\n${bad.join('\n')}`);
    const time = [...first.output.matchAll(/^out_time=([^\r\n]+)/gm)].at(-1)?.[1] ?? '';
    const parts = time.startsWith('-') ? [] : time.split(':').map(Number);
    const decoded = parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : 0;
    const audioDuration = await duration(mix);
    const claimed = Number(audioDuration) || 0;
    if (!first.output.includes('Estimating duration from bitrate') && claimed > 0 && claimed - decoded > Math.max(claimed * 0.05, 0.15))
      fail(`only ${decoded} s of the ${audioDuration} s that '${mix}' claims could be decoded: the file is damaged or cut off`);
    if (errors.length)
      emit(
        `mux.sh: note: ffmpeg complained about the header/ending of '${mix}' (typical of a WAV streamed with 'ffmpeg … -f wav -', whose length is a placeholder), but all ${decoded} s decoded; continuing`
      );
    let values = measurement(first.output);
    let pre = '';
    if (values && Number(values.input_i) > 0) {
      const gain = (Number(values.input_i) + 14).toFixed(2);
      pre = `volume=-${gain}dB,`;
      emit(
        `mux.sh: warning: the mix measures ${values.input_i} LUFS, louder than the 0 LUFS loudnorm accepts (it is almost certainly clipping); turning it down ${gain} dB before normalising. Lower the mix and mux again`
      );
      first = await run('ffmpeg', [
        '-hide_banner',
        '-nostats',
        '-i',
        mix,
        '-af',
        `${pre}loudnorm=I=-14:TP=-1.2:LRA=11:print_format=json`,
        '-f',
        'null',
        '-'
      ]);
      if (first.code !== 0)
        fail(`ffmpeg cannot measure the turned-down audio '${mix}': ${first.output.trim().split('\n').slice(-2).join('\n')}`);
      values = measurement(first.output);
      if (!values) fail(`could not measure '${mix}' even turned down ${gain} dB`);
    }
    const norm = values
      ? `${pre}loudnorm=I=-14:TP=-1.2:LRA=11:measured_I=${values.input_i}:measured_TP=${values.input_tp}:measured_LRA=${values.input_lra}:measured_thresh=${values.input_thresh}:offset=${values.target_offset}:linear=true`
      : 'anull';
    if (!values) emit('mux.sh: warning: the audio is silent or quieter than -70 LUFS, so loudness normalisation was skipped');
    const videoDuration = await duration(video);
    const pad =
      claimed > 0 && Number(videoDuration) > 0 && claimed < Number(videoDuration) - 0.02 ? `,apad=whole_dur=${videoDuration}` : '';
    if (pad) emit(`mux.sh: note: the audio (${audioDuration} s) is shorter than the video (${videoDuration} s); padding it with silence`);
    let vf = `fps=${fps}${grain === 0 ? '' : `,noise=c0s=${grain}:allf=t`}`;
    const colorArgs =
      color === 'bt709' ? ['-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'] : [];
    vf += color
      ? ',scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p,setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709'
      : ',format=yuv420p';
    let ceiling = -1.6;
    const audioFilter = () =>
      `${norm}${values ? `,aresample=192000,alimiter=limit=${(10 ** (ceiling / 20)).toFixed(4)}:attack=10:release=200:level=disabled:latency=1` : ''},aresample=48000${pad}`;
    const finish = async (message: string) => {
      if (!(await stat(temp).catch(() => null))?.size) fail(message);
      if (shouldAbort()) {
        cancelled = true;
        throw new Error(t('logs.render.cancel'));
      }
      try {
        await rename(temp, out);
      } catch {
        fail(message);
      }
    };
    const initial = await run('ffmpeg', [
      '-y',
      '-loglevel',
      'error',
      '-i',
      video,
      '-i',
      mix,
      '-filter_complex',
      `[0:v]${vf}[v];[1:a]${audioFilter()}[a]`,
      '-map',
      '[v]',
      '-map',
      '[a]',
      '-c:v',
      'libx264',
      '-preset',
      'slow',
      '-crf',
      '19',
      '-r',
      String(fps),
      ...colorArgs,
      '-c:a',
      'aac',
      '-b:a',
      '256k',
      '-movflags',
      '+faststart',
      '-shortest',
      temp
    ]);
    if (initial.code !== 0) fail(`ffmpeg failed while writing '${out}': ${initial.output.trim()}`);
    await finish(`could not move the finished film to '${out}'`);
    emit(out);
    const measure = async () =>
      (await run('ffmpeg', ['-hide_banner', '-nostats', '-i', out, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-'])).output
        .split(/\r?\n/)
        .filter((line) => /^\s+(I|LRA|Peak):/.test(line))
        .slice(0, 3);
    let result = await measure();
    for (let n = 0; values && n < 3; n++) {
      const peak = result
        .find((line) => /^\s*Peak:/.test(line))
        ?.trim()
        .split(/\s+/)[1];
      if (!peak || !(Number(peak) > -1)) break;
      ceiling = Number((ceiling - (Number(peak) + 1.3)).toFixed(2));
      emit(
        `mux.sh: note: true peak ${peak} dB after encoding; encoding the audio again with the limiter at ${ceiling.toFixed(2)} dBFS (picture copied)`
      );
      const retry = await run('ffmpeg', [
        '-y',
        '-loglevel',
        'error',
        '-i',
        out,
        '-i',
        mix,
        '-filter_complex',
        `[1:a]${audioFilter()}[a]`,
        '-map',
        '0:v',
        '-map',
        '[a]',
        '-c:v',
        'copy',
        '-c:a',
        'aac',
        '-b:a',
        '256k',
        '-movflags',
        '+faststart',
        '-shortest',
        temp
      ]);
      if (retry.code !== 0) fail(`ffmpeg failed while encoding the audio of '${out}' again: ${retry.output.trim()}`);
      await finish(`could not replace '${out}' with the re-encoded film`);
      result = await measure();
    }
    for (const line of result) emit(line);
    if (values) {
      const loudness =
        result
          .find((line) => /^\s*I:/.test(line))
          ?.trim()
          .split(/\s+/)[1] ?? '';
      const peak =
        result
          .find((line) => /^\s*Peak:/.test(line))
          ?.trim()
          .split(/\s+/)[1] ?? '';
      if (Number(loudness) < -15 || Number(loudness) > -13 || Number(peak) > -1)
        emit(
          `mux.sh: warning: the film missed the target (-14 LUFS, true peak <= -1 dB): measured ${loudness} LUFS, peak ${peak} dB. The mix is probably clipping or has very hot peaks: lower it and tame the peaks, then mux again`
        );
    }
    return { code: 0, out: log, ms: Date.now() - started, cpu: null, memMb: null };
  } catch (error) {
    emit(error instanceof Error ? error.message : String(error));
    return { code: 1, out: log, ms: Date.now() - started, cpu: null, memMb: null };
  } finally {
    await rm(temp, { force: true });
  }
}
