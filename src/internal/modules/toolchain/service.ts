// Toolchain preflight: the pinned bundle's versions are checked before any job runs.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { config, envWithFfmpeg } from '../../shared/config.ts';
import { AppError } from '../../shared/errors.ts';
import { serverLocale, t } from '../../shared/i18n.ts';
import { libraryInfo } from '../styles/service.ts';
import type { PreflightReport, ToolchainRecord } from './model.ts';

const CACHE_MS = 30_000;
let cached: { at: number; locale: string; result: PreflightReport } | null = null;

function cmd(bin: string, args: string[], cwd = config.root, timeout = 15_000) {
  const r = spawnSync(bin, args, { cwd, encoding: 'utf8', timeout, env: envWithFfmpeg() });
  return { ok: r.status === 0, out: `${r.stdout ?? ''}${r.stderr ?? ''}`.trim(), code: r.status };
}

function versionTuple(text: string): number[] | null {
  const m = String(text).match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)] : null;
}

function atLeast(tuple: number[] | null, minimum: number[]): boolean {
  for (let i = 0; i < minimum.length; i += 1) {
    if ((tuple?.[i] ?? 0) > minimum[i]) return true;
    if ((tuple?.[i] ?? 0) < minimum[i]) return false;
  }
  return true;
}

function pythonBin() {
  const venv =
    process.platform === 'win32'
      ? path.join(config.lemoDir, '.venv', 'Scripts', 'python.exe')
      : path.join(config.lemoDir, '.venv', 'bin', 'python');
  return fs.existsSync(venv) ? venv : config.pythonBin;
}

function chromeCheck() {
  // The renderer launches chromium-headless-shell; checking a path is brittle, so launch once.
  const script = `import('playwright-core').then(async (m) => {
    const browser = await m.chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROME || undefined });
    console.log('ready ' + browser.version());
    await browser.close();
  }).catch((e) => { console.error(e.message); process.exit(3) })`;
  const r = cmd(config.nodeBin, ['--input-type=module', '-e', script], config.lemoDir, 40_000);
  const line = r.out
    .split('\n')
    .map((value) => value.trim())
    .find((value) => value.startsWith('ready '));
  return r.ok && line ? { ok: true, detail: line.slice(6) } : { ok: false, detail: t('toolchain.chromeFailed') };
}

export function preflight(): PreflightReport {
  if (cached && cached.locale === serverLocale() && Date.now() - cached.at < CACHE_MS) return cached.result;
  const lib = libraryInfo();
  const checks: PreflightReport['checks'] = [];

  const ffmpeg = cmd('ffmpeg', ['-version']);
  const ffver = versionTuple(ffmpeg.out);
  checks.push({
    id: 'ffmpeg',
    label: t('toolchain.ffmpeg'),
    ok: ffmpeg.ok && atLeast(ffver, [7, 0, 0]),
    detail: ffmpeg.ok ? (ffver ? ffver.join('.') : ffmpeg.out.split('\n')[0]) : t('toolchain.notInPath')
  });
  const ffprobe = cmd('ffprobe', ['-version']).ok;
  checks.push({
    id: 'ffprobe',
    label: t('toolchain.ffprobe'),
    ok: ffprobe,
    detail: ffprobe ? t('toolchain.ready') : t('toolchain.notFound')
  });

  const node = cmd(config.nodeBin, ['--version']);
  checks.push({
    id: 'node',
    label: t('toolchain.node'),
    ok: node.ok && atLeast(versionTuple(node.out), [20, 0, 0]),
    detail: node.ok ? node.out : t('toolchain.notFound')
  });

  const python = cmd(pythonBin(), ['--version']);
  checks.push({
    id: 'python',
    label: t('toolchain.python'),
    ok: python.ok && atLeast(versionTuple(python.out), [3, 11, 0]),
    detail: python.ok ? python.out : t('toolchain.notFound')
  });

  const audio = cmd(pythonBin(), ['-c', 'import numpy, scipy, soundfile, soxr, PIL'], config.root, 60_000);
  checks.push({
    id: 'python-audio',
    label: t('toolchain.audioPackages'),
    ok: audio.ok,
    detail: audio.ok ? 'numpy, scipy, soundfile, soxr, pillow' : t('toolchain.audioMissing')
  });

  const chrome = chromeCheck();
  checks.push({ id: 'chrome', label: t('toolchain.chrome'), ok: chrome.ok, detail: chrome.detail });

  const libOk = lib.exists && fs.existsSync(path.join(config.lemoDir, 'core', 'render', 'video.mjs'));
  checks.push({
    id: 'library',
    label: t('toolchain.library'),
    ok: libOk,
    detail: libOk ? `${lib.path} @ ${lib.commit ?? '?'}` : t('toolchain.libraryMissing', { dir: lib.path })
  });

  const result = { ok: checks.every((c) => c.ok), checks, library: lib, checkedAt: new Date().toISOString() };
  cached = { at: Date.now(), locale: serverLocale(), result };
  return result;
}

/** Version record stored with every job workspace. */
export function toolchainRecord(): ToolchainRecord {
  const checks = preflight().checks;
  return {
    at: new Date().toISOString(),
    commit: libraryInfo().commit,
    versions: Object.fromEntries(checks.map((c) => [c.id, c.detail])),
    ok: checks.every((c) => c.ok)
  };
}

export function assertPreflight() {
  const { ok, checks } = preflight();
  if (ok) return;
  const missing = checks
    .filter((c) => !c.ok)
    .map((c) => `${c.label} (${c.detail})`)
    .join('; ');
  throw new AppError('errors.toolchain.notReady', { missing });
}
