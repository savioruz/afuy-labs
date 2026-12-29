// Integration tests: each flow runs in its own Bun process against a fresh database in a
// temporary data folder, so it never touches the studio database. External services are
// local HTTP mocks; rendering uses the real bundled renderer.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

function runFlow(script: string, timeoutMs = 240_000) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `afuy-flow-${path.basename(script, '.ts')}-`));
  try {
    const env: Record<string, string | undefined> = {
      ...process.env,
      STUDIO_DATA: dir,
      STUDIO_DB: path.join(dir, 'studio.db'),
      STUDIO_SECRET_KEY_FILE: path.join(dir, 'secret.key'),
      STUDIO_SECRET_KEY: undefined,
      STUDIO_LLM_TIMEOUT_MS: '10000',
      STUDIO_LOCALE: 'en'
    };
    const child = spawnSync(process.execPath, [path.join('test', 'flows', script)], {
      cwd: root,
      env,
      encoding: 'utf8',
      timeout: timeoutMs
    });
    const output = `${child.stdout ?? ''}\n${child.stderr ?? ''}`;
    assert.equal(child.status, 0, `${script} failed (status ${child.status}):\n${output.slice(-4000)}`);
    const line = output.split('\n').find((row) => row.startsWith('FLOW_RESULT '));
    assert.ok(line, `no FLOW_RESULT in ${script}:\n${output.slice(-2000)}`);
    return JSON.parse(line.slice('FLOW_RESULT '.length)) as { ok: boolean; [key: string]: unknown };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('trending: fetch, classify, store, budget, inbox and music from a trend song', { timeout: 120_000 }, () => {
  const result = runFlow('trending-flow.ts', 110_000);
  assert.equal(result.ok, true);
  assert.ok((result.items as number) > 0);
});

test('music: click track analysis, beat grid, pipeline, picture-only MP4', { timeout: 300_000 }, () => {
  const result = runFlow('music-flow.ts', 290_000);
  assert.equal(result.ok, true);
  assert.ok(Math.abs((result.bpm as number) - 120) <= 2);
  assert.ok(Math.abs((result.duration as number) - 4) < 0.4);
});
