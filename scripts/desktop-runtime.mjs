import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtime = process.env.AFUY_DESKTOP_RUNTIME
  ? path.resolve(process.env.AFUY_DESKTOP_RUNTIME)
  : path.join(root, '.desktop-runtime');
if (!path.isAbsolute(runtime)) throw new Error('AFUY_DESKTOP_RUNTIME harus berupa path absolut');
const platform = process.platform === 'win32' ? 'windows' : process.platform;
const arch = { arm64: 'aarch64', x64: 'x86_64' }[process.arch];
const target = `${platform}-${arch}`;
const ffmpegAssets = {
  'linux-x86_64': ['ffmpeg-linux-x64', 'ffprobe-linux-x64'],
  'darwin-aarch64': ['ffmpeg-osx-arm64', 'ffprobe-osx-arm64'],
  'windows-x86_64': ['ffmpeg-win-x64.exe', 'ffprobe-win-x64.exe'],
}[target];
if (!ffmpegAssets) throw new Error(`Runtime desktop belum mendukung target ${target}`);
const exe = platform === 'windows' ? '.exe' : '';
const bin = path.join(runtime, 'bin');
const browsers = path.join(runtime, 'browsers');

function commandPath(name) {
  const command = platform === 'windows' ? 'where' : 'which';
  return execFileSync(command, [name], { encoding: 'utf8' }).trim().split(/\r?\n/)[0];
}

function copyExecutable(source, name) {
  const destination = path.join(bin, `${name}${exe}`);
  fs.copyFileSync(source, destination);
  if (platform !== 'windows') fs.chmodSync(destination, 0o755);
}

async function download(url, destination) {
  const response = await fetch(url, { redirect: 'follow' });
  if (!response.ok || !response.body) throw new Error(`Gagal mengunduh ${url}: HTTP ${response.status}`);
  await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(destination));
}

function hasBrowser(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).some((entry) => entry.isDirectory()
    ? hasBrowser(path.join(dir, entry.name))
    : /^(chrome-headless-shell|chrome-headless-shell\.exe|headless_shell)$/.test(entry.name));
}

fs.rmSync(runtime, { recursive: true, force: true });
fs.mkdirSync(bin, { recursive: true });
fs.mkdirSync(browsers, { recursive: true });

console.log('runtime: bun and node');
copyExecutable(commandPath('bun'), 'bun');
copyExecutable(process.execPath, 'node');

console.log('runtime: python');
const python = platform === 'windows' ? 'python' : 'python3';
const prefix = execFileSync(python, ['-c', 'import sys; print(sys.prefix)'], { encoding: 'utf8' }).trim();
if (platform === 'windows') {
  fs.cpSync(prefix, bin, { recursive: true, dereference: true });
} else {
  fs.cpSync(prefix, runtime, { recursive: true, dereference: true });
  const pythonBin = path.join(bin, 'python');
  if (!fs.existsSync(pythonBin)) {
    const candidate = fs.readdirSync(bin).find((name) => /^python3\.\d+$/.test(name));
    if (!candidate) throw new Error(`Executable Python tidak ditemukan di ${bin}`);
    fs.copyFileSync(path.join(bin, candidate), pythonBin);
    fs.chmodSync(pythonBin, 0o755);
  }
}
const runtimePython = path.join(bin, `python${exe}`);
if (!fs.existsSync(runtimePython)) throw new Error(`Executable Python tidak ditemukan: ${runtimePython}`);
execFileSync(runtimePython, ['-m', 'pip', 'install', '--break-system-packages', '--disable-pip-version-check', '--no-cache-dir', '--quiet', '-r', path.join(root, 'vendor/lemo-opuscar/requirements.txt')], { stdio: 'inherit' });

console.log('runtime: ffmpeg and ffprobe');
const assetBase = 'https://github.com/shaka-project/static-ffmpeg-binaries/releases/download/n8.1.2-2';
for (const [index, name] of ['ffmpeg', 'ffprobe'].entries()) {
  const destination = path.join(bin, `${name}${exe}`);
  await download(`${assetBase}/${ffmpegAssets[index]}`, destination);
  if (platform !== 'windows') fs.chmodSync(destination, 0o755);
}

console.log('runtime: chromium-headless-shell');
const playwrightCli = path.join(root, 'vendor/lemo-opuscar/node_modules/playwright-core/cli.js');
execFileSync(process.execPath, [playwrightCli, 'install', 'chromium-headless-shell'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: browsers },
});

console.log('runtime: verify');
for (const [name, args] of [
  ['bun', ['--version']],
  ['node', ['--version']],
  ['ffmpeg', ['-version']],
  ['ffprobe', ['-version']],
  ['python', ['-c', 'import numpy, scipy, soundfile, soxr, PIL']],
]) {
  execFileSync(path.join(bin, `${name}${exe}`), args, { stdio: 'ignore' });
}
if (!hasBrowser(browsers)) throw new Error('browsers tidak berisi Chromium headless shell Playwright');
console.log(`runtime siap: ${runtime}`);
