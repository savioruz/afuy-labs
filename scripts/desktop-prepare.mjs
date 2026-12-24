import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtime = process.env.AFUY_DESKTOP_RUNTIME;
if (!runtime || !path.isAbsolute(runtime)) throw new Error('AFUY_DESKTOP_RUNTIME harus menunjuk direktori runtime absolut untuk platform dan arsitektur target');
for (const key of ['AFUY_UPDATE_ENDPOINT', 'AFUY_UPDATE_PUBLIC_KEY', 'TAURI_SIGNING_PRIVATE_KEY']) {
  if (!process.env[key]?.trim()) throw new Error(`${key} wajib diisi untuk membuat paket desktop`);
}
const arch = { arm64: 'aarch64', x64: 'x86_64' }[process.arch];
const platform = process.platform === 'win32' ? 'windows' : process.platform;
if (process.env.TAURI_ENV_PLATFORM !== platform || process.env.TAURI_ENV_ARCH !== arch) {
  throw new Error(`Build harus berjalan pada platform dan arsitektur target; host ${process.platform}/${process.arch}, target ${process.env.TAURI_ENV_TARGET_TRIPLE ?? 'tidak diketahui'}`);
}
const endpoint = new URL(process.env.AFUY_UPDATE_ENDPOINT);
if (!['http:', 'https:'].includes(endpoint.protocol) || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
  throw new Error('AFUY_UPDATE_ENDPOINT harus berupa URL dasar HTTP(S) tanpa kredensial, query, atau fragment');
}
const suffix = process.platform === 'win32' ? '.exe' : '';
for (const name of ['bun', 'node', 'python', 'ffmpeg', 'ffprobe']) {
  const file = path.join(runtime, 'bin', `${name}${suffix}`);
  if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) throw new Error(`Runtime tidak lengkap: ${file}`);
}
if (!fs.statSync(path.join(runtime, 'browsers'), { throwIfNoEntry: false })?.isDirectory()) throw new Error('Runtime harus menyertakan direktori browsers Playwright');
const browserDir = path.join(runtime, 'browsers');
function hasBrowser(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).some((entry) => entry.isDirectory()
    ? hasBrowser(path.join(dir, entry.name))
    : /^(chrome-headless-shell|chrome-headless-shell\.exe|headless_shell)$/.test(entry.name));
}
if (!hasBrowser(browserDir)) throw new Error('Runtime browsers tidak berisi Chromium headless shell Playwright');
for (const [program, args] of [
  ['bun', ['--version']], ['node', ['--version']], ['ffmpeg', ['-version']], ['ffprobe', ['-version']],
  ['python', ['-c', 'import numpy, scipy, soundfile, soxr, PIL']]
]) {
  const result = spawnSync(path.join(runtime, 'bin', `${program}${suffix}`), args, { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`Runtime ${program} tidak dapat digunakan: ${result.error?.message ?? result.stderr ?? ''}`);
}
for (const source of ['node_modules', 'vendor/lemo-opuscar/node_modules', 'vendor/lemo-opuscar/core/render/video.mjs']) {
  if (!fs.existsSync(path.join(root, source))) throw new Error(`Dependensi belum tersedia: ${source}`);
}
const build = spawnSync('bun', ['run', 'build'], { cwd: root, stdio: 'inherit' });
if (build.status !== 0) throw new Error('Build SvelteKit gagal');
const stage = path.join(root, 'desktop-stage');
fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(path.join(stage, 'empty'), { recursive: true });
fs.writeFileSync(path.join(stage, 'empty', 'index.html'), '<!doctype html><title>Afuy Labs</title>');
const resources = path.join(stage, 'resources');
fs.mkdirSync(resources, { recursive: true });
const modulesDir = path.join(root, 'src', 'internal', 'modules');
const moduleRuntimes = fs
  .readdirSync(modulesDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && fs.statSync(path.join(modulesDir, entry.name, 'runtime'), { throwIfNoEntry: false })?.isDirectory())
  .map((entry) => path.join('src', 'internal', 'modules', entry.name, 'runtime'));
for (const source of ['build', 'package.json', 'vendor/lemo-opuscar', 'src/migrations', ...moduleRuntimes]) {
  fs.cpSync(path.join(root, source), path.join(resources, source), {
    recursive: true,
    dereference: true,
    filter: (file) => {
      const parts = file.split(path.sep);
      return !parts.some((part) => part === '.git' || part === '.venv')
        && !(platform === 'linux' && parts.includes('node_modules')
          && parts.some((part) => /-linux-(?:x64|arm64)-musl(?:@.*)?$/.test(part)));
    }
  });
}
const workerBundle = spawnSync('bun', ['build', 'worker/worker.mjs', '--target=bun', '--outfile', path.join(resources, 'worker', 'worker.mjs')], {
  cwd: root,
  stdio: 'inherit'
});
if (workerBundle.status !== 0) throw new Error('Bundle worker gagal');
fs.cpSync(runtime, path.join(resources, 'runtime'), { recursive: true, dereference: true });
