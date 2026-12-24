// Renderer adapter: spawns the pinned lemo-opuscar tools. No upstream file is rewritten.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { config, envWithFfmpeg } from '../../shared/config.ts';
import { AppError } from '../../shared/errors.ts';
import { t } from '../../shared/i18n.ts';
import type { FrameSize, ToolHooks, ToolRun } from './model.ts';
import { muxWindows } from './mux.ts';

const TIMEOUT_MS = 45 * 60_000;
const GPU_NOISE = /GPU stall|WebGL runs on software|gl_display|gl_ozone|viz_main|vaapi|sandbox_linux/;

interface ToolCommand extends ToolHooks {
  cmd: string;
  args: string[];
  cwd?: string;
  timeoutMs?: number;
}

/** Run one tool: stream its lines, sample CPU and memory, stop it when the job is cancelled. */
export function runTool({
  cmd,
  args,
  cwd = config.lemoDir,
  timeoutMs = TIMEOUT_MS,
  onLine = () => {},
  shouldAbort = () => false
}: ToolCommand): Promise<ToolRun> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const windows = process.platform === 'win32';
    const child = spawn(cmd, args, { cwd, env: envWithFfmpeg(), detached: !windows });
    const cpu: number[] = [];
    let out = '';
    let aborted = false;
    let maxMem = 0;
    let terminating = false;
    let closed = false;
    let killTimer: NodeJS.Timeout | undefined;

    const feed = (chunk: Buffer) => {
      const text = chunk.toString();
      out = (out + text).slice(-120_000);
      for (const line of text.split('\n')) {
        const clean = line.trim();
        if (clean && !GPU_NOISE.test(clean)) onLine(clean.slice(0, 500));
      }
    };
    child.stdout.on('data', feed);
    child.stderr.on('data', feed);

    const sampler = windows
      ? undefined
      : setInterval(() => {
          const sample = spawnSync('ps', ['-o', '%cpu=,rss=', '-p', String(child.pid)], { encoding: 'utf8' });
          const [percent, rss] = (sample.stdout ?? '').trim().split(/\s+/).map(Number);
          if (Number.isFinite(percent)) cpu.push(percent);
          if (Number.isFinite(rss)) maxMem = Math.max(maxMem, rss / 1024);
        }, 1000);
    const terminate = () => {
      if (terminating || closed || !child.pid) return;
      terminating = true;
      if (windows) {
        const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
        killer.on('error', () => {
          if (!closed) child.kill();
        });
        killer.on('close', (code) => {
          if (code !== 0 && !closed) child.kill();
        });
        return;
      }
      const signalGroup = (signal: NodeJS.Signals) => {
        if (closed || !child.pid) return;
        try {
          process.kill(-child.pid, signal);
        } catch {
          child.kill(signal);
        }
      };
      signalGroup('SIGTERM');
      killTimer = setTimeout(() => signalGroup('SIGKILL'), 5000);
      killTimer.unref();
    };
    const guard = setInterval(() => {
      if (aborted || !shouldAbort()) return;
      aborted = true;
      onLine(t('logs.render.cancel'));
      terminate();
    }, 700);
    const timeout = setTimeout(() => {
      onLine(t('logs.render.timeout', { seconds: Math.round(timeoutMs / 1000) }));
      terminate();
    }, timeoutMs);
    const stop = () => {
      closed = true;
      clearInterval(sampler);
      clearInterval(guard);
      clearTimeout(timeout);
      clearTimeout(killTimer);
    };

    child.on('close', (code) => {
      stop();
      const mean = cpu.length ? cpu.reduce((sum, value) => sum + value, 0) / cpu.length : null;
      resolve({
        code: code ?? -1,
        out,
        ms: Date.now() - started,
        cpu: mean === null ? null : Math.round(mean * 10) / 10,
        memMb: maxMem ? Math.round(maxMem) : null
      });
    });
    child.on('error', (error) => {
      stop();
      reject(new Error(`spawn ${cmd}: ${error.message}`));
    });
  });
}

interface FilmInput extends FrameSize, ToolHooks {
  projectDir: string;
}

export async function renderVideo({
  projectDir,
  out,
  width,
  height,
  fps,
  workers,
  ...hooks
}: FilmInput & { out: string; fps: number; workers: number }): Promise<ToolRun> {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const run = await runTool({
    cmd: config.nodeBin,
    args: [
      'core/render/video.mjs',
      path.resolve(projectDir),
      '--fps',
      String(fps),
      '--workers',
      String(workers),
      '--size',
      `${width}x${height}`,
      '--out',
      path.resolve(out)
    ],
    ...hooks
  });
  const label = t('errors.render.video');
  assertPageRun(run, label);
  assertOutput(out, label);
  return run;
}

/** Stills named `t_<seconds>.jpg`, as listPreviews reads them. */
export async function renderStills({
  projectDir,
  times,
  outDir,
  width,
  height,
  ...hooks
}: FilmInput & { times: number[]; outDir: string }) {
  fs.mkdirSync(outDir, { recursive: true });
  const run = await runTool({
    cmd: config.nodeBin,
    args: [
      'core/render/still.mjs',
      path.resolve(projectDir),
      ...times.map((t) => t.toFixed(2)),
      '--size',
      `${width}x${height}`,
      '--out',
      path.resolve(outDir),
      '--prefix',
      't_'
    ],
    ...hooks
  });
  assertPageRun(run, t('errors.render.stills'));
}

/** Join picture and sound into the final MP4. `grain` is the film grain strength, 0 for flat styles. */
export async function mux({
  video,
  mix,
  out,
  fps,
  grain,
  ...hooks
}: ToolHooks & { video: string; mix: string; out: string; fps: number; grain: number }) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const input = { video: path.resolve(video), mix: path.resolve(mix), out: path.resolve(out), fps, grain, ...hooks };
  const run =
    process.platform === 'win32'
      ? await muxWindows(input)
      : await runTool({ cmd: 'sh', args: ['core/render/mux.sh', input.video, input.mix, input.out, String(fps), String(grain)], ...hooks });
  const label = t('errors.render.mux');
  assertExit(run, label);
  assertOutput(out, label);
}

export function mediaDuration(file: string): number | null {
  const seconds = Number(probe(file, ['-show_entries', 'format=duration']));
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

/** Pixel size of a picture, or null when the file is not a decodable image. */
export function imageSize(file: string): FrameSize | null {
  const [width, height] = probe(file, ['-select_streams', 'v:0', '-show_entries', 'stream=width,height']).split(/\s+/).map(Number);
  return width > 0 && height > 0 ? { width, height } : null;
}

/** Share of a picture that is clearly brighter than black, 0..1. */
export function litShare(file: string): number {
  const { stdout } = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-i', file, '-frames:v', '1', '-vf', 'scale=36:64,format=gray', '-f', 'rawvideo', '-'],
    { env: envWithFfmpeg() }
  );
  return stdout.length ? stdout.filter((luma) => luma > 40).length / stdout.length : 0;
}

function probe(file: string, entries: string[]): string {
  const run = spawnSync('ffprobe', ['-v', 'error', ...entries, '-of', 'default=nw=1:nk=1', file], {
    encoding: 'utf8',
    env: envWithFfmpeg()
  });
  return (run.stdout ?? '').trim();
}

function assertExit({ code, out }: ToolRun, label: string) {
  if (code === 0) return;
  throw new Error(t('errors.render.failed', { label, code, tail: out.trim().split('\n').slice(-12).join('\n') }).trim());
}

/** A page that logged a runtime error renders blank frames with exit code 0. */
function assertPageRun(run: ToolRun, label: string) {
  assertExit(run, label);
  const broken = run.out.split('\n').find((line) => /^\s*\[page\].*(SyntaxError|TypeError|ReferenceError|Error:)/.test(line));
  if (broken)
    throw new AppError('errors.render.pageFailed', {
      error: broken
        .trim()
        .replace(/^\[page\]\s*/, '')
        .slice(0, 300)
    });
}

function assertOutput(file: string, label: string) {
  if (!fs.existsSync(file) || fs.statSync(file).size === 0) throw new AppError('errors.render.noOutput', { label });
}
