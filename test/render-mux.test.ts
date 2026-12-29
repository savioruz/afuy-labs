import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { muxWindows } from '../src/internal/modules/render/mux.ts';

function ffmpeg(args: string[]): Buffer {
  const result = spawnSync('ffmpeg', ['-v', 'error', ...args], { maxBuffer: 8 * 1024 * 1024 });
  assert.equal(result.status, 0, result.error?.message ?? result.stderr.toString());
  return result.stdout;
}

function peak(file: string): number {
  const pcm = ffmpeg(['-i', file, '-map', '0:a:0', '-f', 's16le', '-ac', '1', '-ar', '48000', '-']);
  assert.ok(pcm.length > 0, 'output must contain decodable audio');
  let max = 0;
  for (let i = 0; i + 1 < pcm.length; i += 2) max = Math.max(max, Math.abs(pcm.readInt16LE(i)));
  return max;
}

test('muxWindows uses real ffmpeg and cleans up failures and cancelled children', async (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'mux with spaces '));
  const video = path.join(dir, 'source video.mp4');
  const tone = path.join(dir, 'tone audio.wav');
  const silence = path.join(dir, 'silent audio.wav');
  const out = path.join(dir, 'finished film.mp4');
  const args = { video, mix: tone, out, fps: 25, grain: 0 };
  const noParts = () =>
    assert.deepEqual(
      readdirSync(dir).filter((name) => name.includes('.part')),
      []
    );
  try {
    ffmpeg(['-y', '-f', 'lavfi', '-i', 'color=c=blue:s=64x64:r=25:d=0.8', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', video]);
    ffmpeg(['-y', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=0.8', '-c:a', 'pcm_s16le', tone]);
    ffmpeg(['-y', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono', '-t', '0.8', '-c:a', 'pcm_s16le', silence]);

    await t.test('writes a playable film with audible tone using paths with spaces', async () => {
      const result = await muxWindows(args);
      assert.equal(result.code, 0, result.out);
      const streams = JSON.parse(
        execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'json', out], { encoding: 'utf8' })
      );
      assert.deepEqual(streams.streams.map((stream: { codec_type: string }) => stream.codec_type).sort(), ['audio', 'video']);
      ffmpeg(['-i', out, '-map', '0:v:0', '-f', 'null', '-']);
      assert.ok(peak(out) > 500, 'tone must remain audible');
      noParts();
    });

    await t.test('writes playable silent audio', async () => {
      const result = await muxWindows({ ...args, mix: silence });
      assert.equal(result.code, 0, result.out);
      assert.ok(peak(out) <= 2, 'silent input must remain silent');
      noParts();
    });

    await t.test('rejects invalid and truncated audio without replacing the existing film', async () => {
      const original = Buffer.from('existing destination');
      const invalid = path.join(dir, 'invalid.wav');
      const truncated = path.join(dir, 'truncated.wav');
      writeFileSync(invalid, 'not audio');
      const wav = readFileSync(tone);
      writeFileSync(truncated, wav.subarray(0, Math.floor(wav.length * 0.75)));
      for (const mix of [invalid, truncated]) {
        writeFileSync(out, original);
        const result = await muxWindows({ ...args, mix });
        assert.notEqual(result.code, 0, `${path.basename(mix)} was accepted`);
        assert.deepEqual(readFileSync(out), original);
        noParts();
      }
    });

    await t.test('terminates and reaps the active child on cancellation', { skip: process.platform === 'win32' }, async () => {
      let abort = false;
      let pid: number | undefined;
      let resume: NodeJS.Timeout | undefined;
      // The real child and mux cancellation guard use the platform clock.
      const poll = setInterval(() => {
        const processes = execFileSync('ps', ['-axo', 'pid=,ppid=,comm='], { encoding: 'utf8' });
        for (const line of processes.split('\n')) {
          const match = line.trim().match(/^(\d+)\s+(\d+)\s+(.+)$/);
          if (match && Number(match[2]) === process.pid && /(?:^|\/)ff(?:mpeg|probe)$/.test(match[3])) {
            const candidate = Number(match[1]);
            try {
              process.kill(candidate, 'SIGSTOP');
              pid = candidate;
              abort = true;
              clearInterval(poll);
              resume = setTimeout(() => {
                try {
                  process.kill(candidate, 'SIGCONT');
                } catch {}
              }, 1200);
            } catch {}
            break;
          }
        }
      }, 5);
      try {
        const result = await muxWindows({ ...args, shouldAbort: () => abort });
        assert.ok(pid, 'a running ffmpeg or ffprobe child must be observed');
        assert.notEqual(result.code, 0, 'cancellation must fail the mux');
        const childPid = pid;
        assert.throws(
          () => process.kill(childPid, 0),
          (error: NodeJS.ErrnoException) => error.code === 'ESRCH'
        );
        noParts();
      } finally {
        clearInterval(poll);
        clearTimeout(resume);
        if (pid) {
          try {
            process.kill(pid, 'SIGCONT');
          } catch {}
        }
      }
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
