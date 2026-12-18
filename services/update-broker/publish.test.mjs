import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { publishRelease, parseArgs } from './publish.mjs';

const signature = Buffer.from(`untrusted comment: signature from minisign secret key\n${Buffer.alloc(74).toString('base64')}\ntrusted comment: timestamp:0\n${Buffer.alloc(64).toString('base64')}\n`).toString('base64');

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'afuy-publish-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const artifact = join(dir, 'afuy.tar.gz');
  const sig = `${artifact}.sig`;
  await writeFile(artifact, 'artifact bytes');
  await writeFile(sig, `${signature}\n`);
  return { artifact, signaturePath: sig, version: '1.2.3', target: 'darwin', arch: 'aarch64', notes: 'Notes' };
}

function storage(initial = {}) {
  const objects = new Map(Object.entries(initial).map(([key, value]) => [key, Buffer.from(value)]));
  const etags = new Map([...objects.keys()].map((key) => [key, '"initial"']));
  let serial = 0;
  return {
    objects,
    failKey: null,
    async send(command) {
      const { Key, Body, IfMatch, IfNoneMatch } = command.input;
      if (command instanceof GetObjectCommand) {
        if (!objects.has(Key)) throw Object.assign(new Error('missing'), { name: 'NoSuchKey', $metadata: { httpStatusCode: 404 } });
        const body = objects.get(Key);
        return { Body: Readable.from([body]), ETag: etags.get(Key), ContentLength: body.length };
      }
      assert.ok(command instanceof PutObjectCommand);
      if (Key === this.failKey) throw new Error('upload failed');
      if ((IfNoneMatch === '*' && objects.has(Key)) || (IfMatch && etags.get(Key) !== IfMatch)) {
        throw Object.assign(new Error('conflict'), { name: 'PreconditionFailed', $metadata: { httpStatusCode: 412 } });
      }
      const chunks = [];
      if (typeof Body === 'string' || Buffer.isBuffer(Body)) chunks.push(Buffer.from(Body));
      else for await (const chunk of Body) chunks.push(Buffer.from(chunk));
      objects.set(Key, Buffer.concat(chunks));
      etags.set(Key, `"${++serial}"`);
      return { ETag: etags.get(Key) };
    }
  };
}
const config = { bucket: 'private', manifestKey: 'releases/latest.json' };

test('publishes signed artifacts and merges platforms for the same release', async (t) => {
  const options = await fixture(t);
  const old = { version: '1.2.3', notes: 'Notes', pub_date: '2026-01-01T00:00:00Z', platforms: { 'linux-x86_64': { key: 'old/linux.tar.gz', signature } } };
  const s3 = storage({ [config.manifestKey]: JSON.stringify(old) });
  await publishRelease({ client: s3, ...config, ...options });
  const manifest = JSON.parse(s3.objects.get(config.manifestKey));
  assert.deepEqual(manifest.platforms['linux-x86_64'], old.platforms['linux-x86_64']);
  const entry = manifest.platforms['darwin-aarch64'];
  assert.equal(entry.signature, signature);
  assert.equal(s3.objects.get(entry.key).toString(), 'artifact bytes');
  assert.equal(s3.objects.get(`${entry.key}.sig`).toString(), `${signature}\n`);
  assert.equal(manifest.version, '1.2.3');
});

test('an upload failure leaves the visible manifest unchanged', async (t) => {
  const options = await fixture(t);
  const initial = JSON.stringify({ version: '1.2.3', notes: '', pub_date: '2026-01-01T00:00:00Z', platforms: {} });
  const s3 = storage({ [config.manifestKey]: initial });
  s3.failKey = config.manifestKey;
  await assert.rejects(publishRelease({ client: s3, ...config, ...options }));
  assert.equal(s3.objects.get(config.manifestKey).toString(), initial);
});

test('artifact or signature upload failure cannot publish a manifest', async (t) => {
  const options = await fixture(t);
  for (const failSignature of [false, true]) {
    const s3 = storage();
    const send = s3.send.bind(s3);
    s3.send = async (command) => {
      if (command instanceof PutObjectCommand && command.input.Key !== config.manifestKey
        && command.input.Key.endsWith('.sig') === failSignature) throw new Error('upload failed');
      return send(command);
    };
    await assert.rejects(publishRelease({ client: s3, ...config, ...options }));
    assert.equal(s3.objects.has(config.manifestKey), false);
  }
});

test('rejects invalid signature, path, version, and corrupt existing manifests', async (t) => {
  const options = await fixture(t);
  for (const override of [{ target: '../linux' }, { version: '1.02.3' }, { artifact: join(tmpdir(), 'missing') }]) {
    const s3 = storage();
    await assert.rejects(publishRelease({ client: s3, ...config, ...options, ...override }));
    assert.equal(s3.objects.size, 0);
  }
  await writeFile(options.signaturePath, 'not a signature');
  const s3 = storage();
  await assert.rejects(publishRelease({ client: s3, ...config, ...options }));
  assert.equal(s3.objects.size, 0);
  await writeFile(options.signaturePath, signature);
  const broken = storage({ [config.manifestKey]: '{"version":"1.2.3"}' });
  await assert.rejects(publishRelease({ client: broken, ...config, ...options }));
  assert.equal(broken.objects.size, 1);
});

test('new version cannot inherit platforms signed for a different version', async (t) => {
  const options = await fixture(t);
  const old = { version: '1.2.2', notes: 'old', pub_date: '2026-01-01T00:00:00Z', platforms: { 'linux-x86_64': { key: 'old/linux.tar.gz', signature } } };
  const s3 = storage({ [config.manifestKey]: JSON.stringify(old) });
  await publishRelease({ client: s3, ...config, ...options });
  const manifest = JSON.parse(s3.objects.get(config.manifestKey));
  assert.equal(manifest.version, '1.2.3');
  assert.equal(manifest.platforms['linux-x86_64'], undefined);
  assert.ok(manifest.platforms['darwin-aarch64']);
});

test('older releases are rejected before uploading any objects', async (t) => {
  const options = await fixture(t);
  for (const [current, candidate] of [
    ['2.0.0', '1.99.99'],
    ['1.10.0', '1.9.99'],
    ['1.2.4', '1.2.3'],
    ['1.2.3', '1.2.3-rc.1'],
    ['1.2.3-rc.10', '1.2.3-rc.2'],
    ['1.2.3-alpha', '1.2.3-9'],
    ['1.2.3-alpha.1', '1.2.3-alpha'],
    ['1.2.3-999999999999999999999999999999', '1.2.3-999999999999999999999999999998'],
    ['999999999999999999999999999999.0.0', '999999999999999999999999999998.0.0']
  ]) {
    const initial = JSON.stringify({ version: current, notes: '', pub_date: '2026-01-01T00:00:00Z', platforms: {} });
    const s3 = storage({ [config.manifestKey]: initial });
    await assert.rejects(publishRelease({ client: s3, ...config, ...options, version: candidate }), /older/i, `${candidate} < ${current}`);
    assert.equal(s3.objects.size, 1);
    assert.equal(s3.objects.get(config.manifestKey).toString(), initial);
  }
});

test('semver equality retains existing platforms across build metadata and v prefix', async (t) => {
  const options = await fixture(t);
  const old = { version: 'v1.2.3-rc.1+first', notes: 'old', pub_date: '2026-01-01T00:00:00Z', platforms: { 'linux-x86_64': { key: 'old/linux.tar.gz', signature } } };
  const s3 = storage({ [config.manifestKey]: JSON.stringify(old) });
  const manifest = await publishRelease({ client: s3, ...config, ...options, version: '1.2.3-rc.1+second', notes: undefined });
  assert.deepEqual(manifest.platforms['linux-x86_64'], old.platforms['linux-x86_64']);
  assert.ok(manifest.platforms['darwin-aarch64']);
  assert.equal(manifest.notes, old.notes);
  assert.equal(manifest.pub_date, old.pub_date);
});

test('newer prereleases replace platforms from older releases', async (t) => {
  const options = await fixture(t);
  for (const [current, candidate] of [
    ['1.2.3-alpha.9', '1.2.3-alpha.10'],
    ['1.2.3-rc.1', '1.2.3'],
    ['1.2.3-9', '1.2.3-alpha'],
    ['1.2.3-alpha', '1.2.3-alpha.1']
  ]) {
    const old = { version: current, notes: '', pub_date: '2026-01-01T00:00:00Z', platforms: { 'linux-x86_64': { key: 'old/linux.tar.gz', signature } } };
    const s3 = storage({ [config.manifestKey]: JSON.stringify(old) });
    const manifest = await publishRelease({ client: s3, ...config, ...options, version: candidate });
    assert.equal(manifest.version, candidate);
    assert.equal(manifest.platforms['linux-x86_64'], undefined);
    assert.ok(manifest.platforms['darwin-aarch64']);
  }
});

test('a concurrent manifest update is not overwritten', async (t) => {
  const options = await fixture(t);
  const old = { version: '1.2.3', notes: '', pub_date: '2026-01-01T00:00:00Z', platforms: {} };
  const s3 = storage({ [config.manifestKey]: JSON.stringify(old) });
  const send = s3.send.bind(s3);
  s3.send = async (command) => {
    if (command instanceof PutObjectCommand && command.input.Key === config.manifestKey) {
      await send(new PutObjectCommand({ Bucket: config.bucket, Key: config.manifestKey, Body: 'concurrent' }));
    }
    return send(command);
  };
  await assert.rejects(publishRelease({ client: s3, ...config, ...options }));
  assert.equal(s3.objects.get(config.manifestKey).toString(), 'concurrent');
});

test('CLI requires each option exactly once', () => {
  assert.throws(() => parseArgs(['--version', '1.2.3']));
  assert.throws(() => parseArgs(['--version', '1.2.3', '--version', '2.0.0']));
  assert.throws(() => parseArgs(['--unknown', 'x']));
});
