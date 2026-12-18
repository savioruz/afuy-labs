import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { S3Client } from '@aws-sdk/client-s3';
import { createBroker, createS3Store } from './broker.mjs';

const signature = Buffer.from('untrusted comment: signature from minisign secret key\nRWQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA\ntrusted comment: timestamp:0\nAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==\n').toString('base64');

const manifest = {
  version: '2.0.0', notes: 'Perbaikan', pub_date: '2026-01-01T00:00:00Z',
  platforms: { 'darwin-aarch64': { key: 'releases/afuy.tar.gz', signature } }
};

async function listen(handler) {
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, url: `http://127.0.0.1:${server.address().port}` };
}

async function setup(t, data = manifest, status = 200) {
  const s3 = await listen((req, res) => {
    if (req.url !== '/private/releases%2Flatest.json?x-id=GetObject' && !req.url.startsWith('/private/releases/latest.json?')) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data));
  });
  const client = new S3Client({ endpoint: s3.url, region: 'us-east-1', forcePathStyle: true, credentials: { accessKeyId: 'test-key', secretAccessKey: 'test-secret' }, maxAttempts: 1 });
  const store = createS3Store({ client, bucket: 'private', manifestKey: 'releases/latest.json', expiresIn: 300 });
  const broker = await listen(createBroker(store));
  t.after(() => { client.destroy(); broker.server.close(); s3.server.close(); });
  return broker.url;
}

test('returns signed private artifact for newer matching release', async (t) => {
  const url = await setup(t);
  const response = await fetch(`${url}/darwin/aarch64/1.9.0`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const result = await response.json();
  assert.deepEqual({ ...result, url: undefined }, { version: '2.0.0', notes: 'Perbaikan', pub_date: '2026-01-01T00:00:00Z', signature, url: undefined });
  const signed = new URL(result.url);
  assert.equal(signed.pathname, '/private/releases/afuy.tar.gz');
  assert.equal(signed.searchParams.get('X-Amz-Expires'), '300');
  assert.ok(signed.searchParams.get('X-Amz-Signature'));
  assert.equal(result.url.includes('test-secret'), false);
});

test('returns no update for equal, newer or unsupported platform versions', async (t) => {
  const url = await setup(t);
  for (const path of ['/darwin/aarch64/2.0.0', '/darwin/aarch64/2.1.0', '/linux/x86_64/1.0.0']) {
    const response = await fetch(url + path);
    assert.equal(response.status, 204);
    assert.equal(await response.text(), '');
  }
});

test('compares prereleases and accepts the optional version prefix', async (t) => {
  const url = await setup(t, { ...manifest, version: 'v2.0.0-rc.10' });
  assert.equal((await fetch(`${url}/darwin/aarch64/v2.0.0-rc.2`)).status, 200);
  assert.equal((await fetch(`${url}/darwin/aarch64/2.0.0`)).status, 204);
});

test('rejects malformed requests without returning a signed URL', async (t) => {
  const url = await setup(t);
  for (const path of ['/darwin/aarch64/01.0.0', '/darwin/unknown/1.0.0', '/unknown/aarch64/1.0.0', '/darwin/aarch64/1.0.0?x=1']) {
    assert.equal((await fetch(url + path)).status, 400);
  }
  assert.equal((await fetch(`${url}/darwin/aarch64/1.0.0`, { method: 'POST' })).status, 405);
});

test('fails closed for invalid manifests or unavailable private storage', async (t) => {
  for (const [data, status] of [[{ ...manifest, pub_date: 'yesterday' }, 200], [{ ...manifest, platforms: { 'darwin-aarch64': { key: 'a', signature: 'https://example.com/file.sig' } } }, 200], [manifest, 500]]) {
    const url = await setup(t, data, status);
    const response = await fetch(`${url}/darwin/aarch64/1.0.0`);
    assert.equal(response.status, 503);
    const body = await response.text();
    assert.equal(body.includes('test-secret'), false);
    assert.equal(body.includes(signature), false);
  }
});

test('rejects invalid manifest targets and unsafe artifact paths', async (t) => {
  for (const platforms of [
    { 'unknown-aarch64': { key: 'release.tar.gz', signature } },
    { 'darwin-unknown': { key: 'release.tar.gz', signature } },
    { 'darwin-aarch64': { key: 'releases/../secret.tar.gz', signature } },
    { 'darwin-aarch64': { key: 'releases/./release.tar.gz', signature } }
  ]) {
    const url = await setup(t, { ...manifest, platforms });
    assert.equal((await fetch(`${url}/darwin/aarch64/1.0.0`)).status, 503);
  }
});

test('orders semantic versions by prerelease precedence and ignores build metadata', async (t) => {
  const url = await setup(t, { ...manifest, version: '1.0.0-rc.1+build.5' });
  for (const [version, status] of [
    ['1.0.0-alpha', 200], ['1.0.0-rc', 200], ['1.0.0-rc.1+other', 204],
    ['1.0.0-rc.2', 204], ['1.0.0', 204]
  ]) {
    assert.equal((await fetch(`${url}/darwin/aarch64/${version}`)).status, status);
  }
});

test('does not expose errors when signing an artifact fails', async (t) => {
  const broker = await listen(createBroker({
    manifest: async () => manifest,
    signedUrl: async () => { throw new Error('private signing secret'); }
  }));
  t.after(() => broker.server.close());
  const response = await fetch(`${broker.url}/darwin/aarch64/1.0.0`);
  assert.equal(response.status, 503);
  assert.equal((await response.text()).includes('private signing secret'), false);
});
