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

function realpathOrResolve(targetPath) {
  if (fs.existsSync(targetPath)) return fs.realpathSync(targetPath);
  const parent = path.dirname(targetPath);
  if (parent === targetPath) return path.resolve(targetPath);
  return path.join(realpathOrResolve(parent), path.basename(targetPath));
}

function countFiles(dir) {
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) total += countFiles(path.join(dir, entry.name));
    else if (entry.isFile() || entry.isSymbolicLink()) total += 1;
  }
  return total;
}

function removeNamedDirs(dir, names) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const full = path.join(dir, entry.name);
    if (names.has(entry.name)) fs.rmSync(full, { recursive: true, force: true });
    else removeNamedDirs(full, names);
  }
}

fs.rmSync(runtime, { recursive: true, force: true });
fs.mkdirSync(bin, { recursive: true });
fs.mkdirSync(browsers, { recursive: true });

console.log('runtime: bun and node');
copyExecutable(commandPath('bun'), 'bun');
copyExecutable(process.execPath, 'node');

console.log('runtime: python');
const python = platform === 'windows' ? 'python' : 'python3';
const prefix = fs.realpathSync(execFileSync(python, ['-c', 'import sys; print(sys.prefix)'], { encoding: 'utf8' }).trim());
fs.cpSync(prefix, platform === 'windows' ? bin : runtime, { recursive: true, verbatimSymlinks: true });
const runtimeReal = fs.realpathSync(runtime);
function isWithinRuntime(targetPath, allowRoot = false) {
  const resolved = realpathOrResolve(targetPath);
  const rel = path.relative(runtimeReal, resolved);
  if (rel === '') return allowRoot;
  return !rel.startsWith('..') && !path.isAbsolute(rel);
}
function sanitizeSymlinks(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) {
      const target = fs.realpathSync(full);
      if (!isWithinRuntime(target)) {
        const stat = fs.statSync(target);
        fs.unlinkSync(full);
        if (stat.isDirectory()) {
          fs.cpSync(target, full, { recursive: true, dereference: true });
        } else {
          fs.copyFileSync(target, full);
          fs.chmodSync(full, stat.mode & 0o777);
        }
      }
    } else if (entry.isDirectory()) {
      sanitizeSymlinks(full);
    }
  }
}
sanitizeSymlinks(platform === 'windows' ? fs.realpathSync(bin) : runtimeReal);
if (platform !== 'windows') {
  const pythonBin = path.join(bin, 'python');
  if (fs.existsSync(pythonBin) && fs.lstatSync(pythonBin).isSymbolicLink()) {
    const target = fs.realpathSync(pythonBin);
    if (!isWithinRuntime(target)) {
      throw new Error(`Symlink Python menunjuk ke luar runtime: ${target}`);
    }
    fs.unlinkSync(pythonBin);
    fs.copyFileSync(target, pythonBin);
    fs.chmodSync(pythonBin, 0o755);
  } else if (!fs.existsSync(pythonBin)) {
    const candidate = fs.readdirSync(bin).find((name) => /^python3\.\d+$/.test(name));
    if (!candidate) throw new Error(`Executable Python tidak ditemukan di ${bin}`);
    fs.copyFileSync(path.join(bin, candidate), pythonBin);
    fs.chmodSync(pythonBin, 0o755);
  }
}
const runtimePython = path.join(bin, `python${exe}`);
if (!fs.existsSync(runtimePython)) throw new Error(`Executable Python tidak ditemukan: ${runtimePython}`);
const pyInfo = JSON.parse(execFileSync(runtimePython, [
  '-c',
  'import json, sys, sysconfig; p = sysconfig.get_paths(); print(json.dumps({"prefix": sys.prefix, "stdlib": p["stdlib"], "purelib": p["purelib"], "platlib": p["platlib"]}))',
], { encoding: 'utf8' }));
for (const [label, allowRoot] of [['prefix', true], ['stdlib', false], ['purelib', false], ['platlib', false]]) {
  const p = pyInfo[label];
  if (!p || !isWithinRuntime(p, allowRoot)) {
    throw new Error(`Python runtime tidak relocatable (${label}: ${p} di luar ${runtimeReal})`);
  }
}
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

console.log('runtime: prune');
const beforePrune = countFiles(runtimeReal);
function rmIfInside(targetPath) {
  if (fs.existsSync(targetPath) && isWithinRuntime(targetPath)) {
    fs.rmSync(targetPath, { recursive: true, force: true });
  }
}
for (const siteDir of new Set([pyInfo.purelib, pyInfo.platlib].map(realpathOrResolve))) {
  if (!isWithinRuntime(siteDir)) continue;
  for (const pkg of ['numpy', 'scipy']) {
    const pkgDir = path.join(siteDir, pkg);
    if (fs.existsSync(pkgDir) && isWithinRuntime(pkgDir)) {
      removeNamedDirs(pkgDir, new Set(['tests', 'test']));
    }
  }
}
const uninstallTargets = JSON.parse(execFileSync(runtimePython, [
  '-c',
  'import importlib.util, json; print(json.dumps([m for m in ("pip", "setuptools", "wheel") if importlib.util.find_spec(m) is not None]))',
], { encoding: 'utf8' }));
if (uninstallTargets.length > 0) {
  execFileSync(runtimePython, ['-m', 'pip', 'uninstall', '--break-system-packages', '-y', '--quiet', ...uninstallTargets], { stdio: 'inherit' });
}
const stdlibReal = realpathOrResolve(pyInfo.stdlib);
if (isWithinRuntime(stdlibReal)) {
  for (const name of ['test', 'idlelib', 'tkinter', 'turtledemo', 'ensurepip', 'lib2to3']) {
    rmIfInside(path.join(stdlibReal, name));
  }
  for (const entry of fs.readdirSync(stdlibReal, { withFileTypes: true })) {
    if (entry.isDirectory() && entry.name.startsWith('config-')) {
      rmIfInside(path.join(stdlibReal, entry.name));
    }
  }
  const dynloadDir = path.join(stdlibReal, 'lib-dynload');
  if (fs.existsSync(dynloadDir) && isWithinRuntime(dynloadDir)) {
    for (const entry of fs.readdirSync(dynloadDir, { withFileTypes: true })) {
      if (entry.name.startsWith('_tkinter')) {
        rmIfInside(path.join(dynloadDir, entry.name));
      }
    }
  }
}
const prefixReal = realpathOrResolve(pyInfo.prefix);
if (isWithinRuntime(prefixReal, true)) {
  if (platform === 'windows') {
    for (const name of ['tcl', 'include', 'libs', 'Doc', 'Scripts']) {
      rmIfInside(path.join(prefixReal, name));
    }
    const dllsDir = path.join(prefixReal, 'DLLs');
    rmIfInside(path.join(dllsDir, '_tkinter.pyd'));
    for (const dir of [dllsDir, prefixReal]) {
      if (!fs.existsSync(dir) || !isWithinRuntime(dir, true)) continue;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (/^(tcl|tk).*\.dll$/i.test(entry.name)) {
          rmIfInside(path.join(dir, entry.name));
        }
      }
    }
  } else {
    for (const name of ['include', 'share']) {
      rmIfInside(path.join(runtimeReal, name));
    }
    const libDir = path.join(runtimeReal, 'lib');
    if (fs.existsSync(libDir) && isWithinRuntime(libDir)) {
      for (const entry of fs.readdirSync(libDir, { withFileTypes: true })) {
        if (entry.isDirectory() && (entry.name === 'pkgconfig' || /^(tcl|tk|itcl|thread)/.test(entry.name))) {
          rmIfInside(path.join(libDir, entry.name));
        } else if (entry.isFile() && /^lib(tcl|tk).*\.(dylib|so(\..*)?)$/.test(entry.name)) {
          rmIfInside(path.join(libDir, entry.name));
        }
      }
    }
    const keepBin = new Set(['bun', 'node', 'ffmpeg', 'ffprobe', 'python']);
    const header = Buffer.alloc(2);
    for (const entry of fs.readdirSync(bin, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      if (keepBin.has(entry.name) || /^python3(\.\d+)?$/.test(entry.name)) continue;
      const full = path.join(bin, entry.name);
      const fd = fs.openSync(full, 'r');
      const read = fs.readSync(fd, header, 0, 2, 0);
      fs.closeSync(fd);
      if (read === 2 && header[0] === 0x23 && header[1] === 0x21) {
        rmIfInside(full);
      }
    }
    for (const entry of fs.readdirSync(bin, { withFileTypes: true })) {
      if (!entry.isSymbolicLink()) continue;
      if (keepBin.has(entry.name) || /^python3(\.\d+)?$/.test(entry.name)) continue;
      const full = path.join(bin, entry.name);
      if (!fs.existsSync(full)) fs.unlinkSync(full);
    }
  }
}
const browsersReal = realpathOrResolve(browsers);
if (isWithinRuntime(browsersReal)) {
  for (const entry of fs.readdirSync(browsersReal, { withFileTypes: true })) {
    if (entry.name.startsWith('ffmpeg-')) {
      rmIfInside(path.join(browsersReal, entry.name));
    }
  }
}
const removedFiles = beforePrune - countFiles(runtimeReal);
console.log(`runtime: pangkas ${removedFiles} file tidak terpakai`);

console.log('runtime: verify');
for (const [name, args] of [
  ['bun', ['--version']],
  ['node', ['--version']],
  ['ffmpeg', ['-version']],
  ['ffprobe', ['-version']],
  ['python', ['-c', 'import numpy, scipy, scipy.signal, scipy.io.wavfile, soundfile, soxr, PIL.Image, fontTools.ttLib']],
]) {
  execFileSync(path.join(bin, `${name}${exe}`), args, { stdio: 'ignore' });
}
if (!hasBrowser(browsers)) throw new Error('browsers tidak berisi Chromium headless shell Playwright');
console.log(`runtime siap: ${runtime}`);
