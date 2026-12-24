// svelte-check runs with checkJs=false, so a JS module can call a name that no longer
// exists and only fail at runtime ("firstLine is not defined"). This catches exactly that
// class: undefined identifiers (TS2304/TS2552) in server/worker JS, ignoring style noise.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOTS = ['src/lib', 'src/internal', 'src/routes', 'worker', 'scripts'];

function collect(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.') || entry.name === 'build') continue;
      collect(full, out);
    } else if (/\.(js|mjs)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

const files = ROOTS.filter((dir) => fs.existsSync(dir)).flatMap((dir) => collect(dir));
if (!files.length) {
  console.error('check-js: no JS files');
  process.exit(1);
}

const run = spawnSync(
  process.platform === 'win32' ? 'npx.cmd' : 'npx',
  [
    'tsc',
    '--ignoreConfig',
    '--noEmit',
    '--allowJs',
    '--allowImportingTsExtensions',
    '--checkJs',
    '--skipLibCheck',
    '--module',
    'esnext',
    '--moduleResolution',
    'bundler',
    '--target',
    'es2022',
    ...files
  ],
  { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
);

const lines = `${run.stdout ?? ''}${run.stderr ?? ''}`
  .split('\n')
  .filter((line) => /error TS(2304|2552)/.test(line));
if (lines.length) {
  console.error(`check-js: undefined names (${lines.length}):`);
  for (const line of lines.slice(0, 40)) console.error(`  ${line.trim()}`);
  process.exit(1);
}
if (run.error) {
  console.error(`check-js: failed to run tsc (${run.error.message})`);
  process.exit(1);
}
console.log(`check-js: ${files.length} JS files, no undefined names`);
