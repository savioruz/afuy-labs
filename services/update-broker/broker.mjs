import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const targets = new Set(['linux', 'windows', 'darwin']);
const architectures = new Set(['x86_64', 'i686', 'aarch64', 'armv7']);
const semverPattern = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

function parseVersion(value) {
  if (typeof value !== 'string' || value.length > 128) return null;
  const match = semverPattern.exec(value);
  if (!match) return null;
  const pre = match[4]?.split('.') ?? [];
  if (pre.some((part) => /^\d+$/.test(part) && part.length > 1 && part[0] === '0')) return null;
  return { core: match.slice(1, 4), pre };
}

function compareNumeric(a, b) {
  return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
}

function compareVersion(a, b) {
  for (let i = 0; i < 3; i++) {
    const comparison = compareNumeric(a.core[i], b.core[i]);
    if (comparison) return comparison;
  }
  if (!a.pre.length || !b.pre.length) return Number(!a.pre.length) - Number(!b.pre.length);
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    if (a.pre[i] === undefined) return -1;
    if (b.pre[i] === undefined) return 1;
    const left = a.pre[i], right = b.pre[i];
    const leftNumeric = /^\d+$/.test(left), rightNumeric = /^\d+$/.test(right);
    const comparison = leftNumeric && rightNumeric ? compareNumeric(left, right)
      : leftNumeric !== rightNumeric ? (leftNumeric ? -1 : 1)
      : left < right ? -1 : left > right ? 1 : 0;
    if (comparison) return comparison;
  }
  return 0;
}

function isDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match) return false;
  const [, year, month, day, hour, minute, second, zone] = match;
  const days = [31, Number(year) % 4 === 0 && (Number(year) % 100 !== 0 || Number(year) % 400 === 0) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return Number(month) >= 1 && Number(month) <= 12 && Number(day) >= 1 && Number(day) <= days[Number(month) - 1]
    && Number(hour) <= 23 && Number(minute) <= 59 && Number(second) <= 59
    && (zone === 'Z' || (Number(zone.slice(1, 3)) <= 23 && Number(zone.slice(4, 6)) <= 59));
}

function validSignature(value) {
  if (typeof value !== 'string' || value.length > 16384) return false;
  const signature = value.trim();
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(signature)) return false;
  const decoded = Buffer.from(signature, 'base64');
  return decoded.toString('base64').replace(/=+$/, '') === signature.replace(/=+$/, '')
    && decoded.toString('utf8').startsWith('untrusted comment:');
}

function parseManifest(manifest) {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest) || !parseVersion(manifest.version)
    || typeof manifest.notes !== 'string' || manifest.notes.length > 65536 || !isDate(manifest.pub_date)
    || !manifest.platforms || typeof manifest.platforms !== 'object' || Array.isArray(manifest.platforms)) throw new Error('Invalid manifest');
  for (const [platform, artifact] of Object.entries(manifest.platforms)) {
    const separator = platform.indexOf('-');
    if (!targets.has(platform.slice(0, separator)) || !architectures.has(platform.slice(separator + 1))
      || !artifact || typeof artifact !== 'object' || Array.isArray(artifact)
      || typeof artifact.key !== 'string' || !artifact.key.trim() || artifact.key.length > 1024
      || /[\x00-\x1f\x7f]/.test(artifact.key) || /(?:^|\/)\.{1,2}(?:\/|$)/.test(artifact.key)
      || !validSignature(artifact.signature)) throw new Error('Invalid artifact');
  }
  return manifest;
}

export function createS3Store({ client, bucket, manifestKey, expiresIn }) {
  return {
    async manifest() {
      const response = await client.send(new GetObjectCommand({ Bucket: bucket, Key: manifestKey }));
      if (!response.Body || (response.ContentLength !== undefined && response.ContentLength > 1048576)) throw new Error('Invalid manifest body');
      let size = 0;
      const chunks = [];
      for await (const chunk of response.Body) {
        size += chunk.length;
        if (size > 1048576) throw new Error('Manifest too large');
        chunks.push(chunk);
      }
      return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    },
    async signedUrl(key) {
      return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn });
    }
  };
}

export function createBroker(store) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      res.writeHead(405).end();
      return;
    }
    const match = /^\/([^/?#]+)\/([^/?#]+)\/([^/?#]+)$/.exec(req.url ?? '');
    const current = match && parseVersion(match[3]);
    if (!match || !targets.has(match[1]) || !architectures.has(match[2]) || !current) {
      res.writeHead(400).end();
      return;
    }
    try {
      const manifest = parseManifest(await store.manifest());
      const artifact = manifest.platforms[`${match[1]}-${match[2]}`];
      if (!artifact || compareVersion(parseVersion(manifest.version), current) <= 0) {
        res.writeHead(204).end();
        return;
      }
      const url = await store.signedUrl(artifact.key);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify({
        version: manifest.version, notes: manifest.notes, pub_date: manifest.pub_date, url, signature: artifact.signature.trim()
      }));
    } catch {
      res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Update service unavailable');
    }
  };
}
