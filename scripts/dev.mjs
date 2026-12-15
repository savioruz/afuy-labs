// `bun run dev`: the web server and the queue worker in one terminal.
// The web server owns the lifetime; if it stops, the worker is stopped too.
// Use `bun run web` or `bun run worker` when you want only one of them.
import { spawn } from 'node:child_process';
import { t } from './i18n.mjs';

const web = { name: 'web', color: '\x1b[36m', proc: null };
const worker = { name: 'worker', color: '\x1b[35m', proc: null };
const RESET = '\x1b[0m';
const DIM = '\x1b[2m';
const plain = !process.stdout.isTTY;

function prefix(stream, target) {
  let buffer = '';
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => {
    buffer += chunk;
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const tag = plain ? `${target.name} |` : `${target.color}${target.name.padEnd(6)}${RESET} ${DIM}|${RESET}`;
      console.log(`${tag} ${line}`);
    }
  });
}

function launch(target, args) {
  if (target === worker) workerStartedAt = Date.now();
  const child = spawn(process.execPath, args, {
    cwd: process.cwd(),
    env: { ...process.env, FORCE_COLOR: process.env.FORCE_COLOR ?? '1' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  target.proc = child;
  prefix(child.stdout, target);
  prefix(child.stderr, target);
  child.on('exit', (code, signal) => onExit(target, code, signal));
  return child;
}

let stopping = false;

function stopAll(code) {
  if (stopping) return;
  stopping = true;
  if (restarting) clearTimeout(restarting);
  for (const target of [worker, web]) {
    if (target.proc && target.proc.exitCode === null) {
      try {
        target.proc.kill('SIGTERM');
      } catch {}
    }
  }
  setTimeout(() => {
    for (const target of [worker, web]) {
      if (target.proc && target.proc.exitCode === null) {
        try {
          target.proc.kill('SIGKILL');
        } catch {}
      }
    }
    process.exit(code);
  }, 1500).unref?.();
}

let workerAttempts = 0;
let workerStartedAt = 0;
let restarting = null;

function onExit(target, code, signal) {
  if (stopping) return;
  if (target === web) {
    console.log(`\n${t('cli.dev.webStopped', { name: target.name, reason: signal ?? `exit ${code}` })}`);
    stopAll(code ?? 0);
    return;
  }
  // A worker that dies (stale lock, crash) used to leave web running silently, so the
  // queue looked alive while nothing consumed it. Restart it, and say so loudly.
  const livedMs = Date.now() - workerStartedAt;
  if (livedMs > 15_000) workerAttempts = 0;
  workerAttempts += 1;
  console.log(t('cli.dev.workerStopped', { name: target.name, reason: signal ?? `exit ${code}`, seconds: Math.round(livedMs / 1000) }));
  if (workerAttempts > 3) {
    console.log(t('cli.dev.workerGaveUp'));
    return;
  }
  const delay = 2000 * workerAttempts;
  console.log(t('cli.dev.workerRetry', { seconds: Math.round(delay / 1000), attempt: workerAttempts }));
  restarting = setTimeout(() => {
    restarting = null;
    if (!stopping) launch(worker, ['worker/worker.mjs']);
  }, delay);
}

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => stopAll(0));

console.log(`${t('cli.dev.banner')}\n`);
launch(worker, ['worker/worker.mjs']);
launch(web, ['run', 'web']);
