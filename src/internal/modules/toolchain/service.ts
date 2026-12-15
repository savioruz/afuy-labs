// Toolchain preflight: the pinned bundle's versions are checked before any job runs.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../../shared/config.ts';
import { libraryInfo } from '../styles/service.ts';
import type { PreflightReport, ToolchainRecord } from './model.ts';

const CACHE_MS = 30_000;
let cached: { at: number; result: PreflightReport } | null = null;

function cmd(bin: string, args: string[], cwd = config.root, timeout = 15_000) {
  const r = spawnSync(bin, args, { cwd, encoding: 'utf8', timeout, env: process.env });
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
  const venv = path.join(config.lemoDir, '.venv', 'bin', 'python');
  return fs.existsSync(venv) ? venv : config.pythonBin;
}

function chromeCheck() {
  // The renderer launches chromium-headless-shell; checking a path is brittle, so launch once.
  const script = `import('playwright-core').then(async (m) => {
    const browser = await m.chromium.launch({ headless: true });
    console.log('ready ' + browser.version());
    await browser.close();
  }).catch((e) => { console.error(e.message); process.exit(3) })`;
  const r = cmd(config.nodeBin, ['--input-type=module', '-e', script], config.lemoDir, 40_000);
  const line = r.out
    .split('\n')
    .map((value) => value.trim())
    .find((value) => value.startsWith('ready '));
  return r.ok && line
    ? { ok: true, detail: line.slice(6) }
    : { ok: false, detail: 'Chrome headless tidak bisa diluncurkan (jalankan sh scripts/setup.sh deps)' };
}

export function preflight(): PreflightReport {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.result;
  const lib = libraryInfo();
  const checks: PreflightReport['checks'] = [];

  const ffmpeg = cmd('ffmpeg', ['-version']);
  const ffver = versionTuple(ffmpeg.out);
  checks.push({
    id: 'ffmpeg',
    label: 'ffmpeg 7+',
    ok: ffmpeg.ok && atLeast(ffver, [7, 0, 0]),
    detail: ffmpeg.ok ? (ffver ? ffver.join('.') : ffmpeg.out.split('\n')[0]) : 'tidak ditemukan di PATH'
  });
  const ffprobe = cmd('ffprobe', ['-version']).ok;
  checks.push({ id: 'ffprobe', label: 'ffprobe', ok: ffprobe, detail: ffprobe ? 'siap' : 'tidak ditemukan' });

  const node = cmd(config.nodeBin, ['--version']);
  checks.push({
    id: 'node',
    label: 'Node 20+',
    ok: node.ok && atLeast(versionTuple(node.out), [20, 0, 0]),
    detail: node.ok ? node.out : 'tidak ditemukan'
  });

  const python = cmd(pythonBin(), ['--version']);
  checks.push({
    id: 'python',
    label: 'Python 3.11+',
    ok: python.ok && atLeast(versionTuple(python.out), [3, 11, 0]),
    detail: python.ok ? python.out : 'tidak ditemukan'
  });

  const audio = cmd(pythonBin(), ['-c', 'import numpy, scipy, soundfile, soxr, PIL'], config.root, 60_000);
  checks.push({
    id: 'python-audio',
    label: 'Paket audio Python',
    ok: audio.ok,
    detail: audio.ok ? 'numpy, scipy, soundfile, soxr, pillow' : 'belum lengkap: jalankan sh scripts/setup.sh deps'
  });

  const chrome = chromeCheck();
  checks.push({ id: 'chrome', label: 'Chrome headless', ok: chrome.ok, detail: chrome.detail });

  const libOk = lib.exists && fs.existsSync(path.join(config.lemoDir, 'core', 'render', 'video.mjs'));
  checks.push({ id: 'library', label: 'Bundle Lemo-Opuscar', ok: libOk, detail: libOk ? `${lib.path} @ ${lib.commit ?? '?'}` : `tidak ditemukan di ${lib.path}` });

  const result = { ok: checks.every((c) => c.ok), checks, library: lib, checkedAt: new Date().toISOString() };
  cached = { at: Date.now(), result };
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
  const missing = checks.filter((c) => !c.ok).map((c) => `${c.label} (${c.detail})`).join('; ');
  throw new Error(`Toolchain belum siap: ${missing}`);
}
