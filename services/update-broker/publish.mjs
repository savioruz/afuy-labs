import { randomUUID } from 'node:crypto';
import { open, readFile, stat as statFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { AbortMultipartUploadCommand, CompleteMultipartUploadCommand, CreateMultipartUploadCommand, GetObjectCommand, PutObjectCommand, S3Client, UploadPartCommand } from '@aws-sdk/client-s3';

const targets = new Set(['linux', 'windows', 'darwin']);
const architectures = new Set(['x86_64', 'i686', 'aarch64', 'armv7']);
const multipartPartSize = 16 * 1024 * 1024;
const versionPattern = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
const usage = `Publish one signed Tauri updater artifact

Usage: node publish.mjs --artifact PATH --signature PATH --version VERSION --target TARGET --arch ARCH [--notes TEXT]

Required environment: S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID,
S3_SECRET_ACCESS_KEY, S3_MANIFEST_KEY. S3_SESSION_TOKEN is optional.
S3_PUBLIC_BASE_URL is optional and must be an HTTP(S) URL without credentials,
query, or fragment; trailing slashes are ignored. When set, each published
platform entry also gets an absolute url for public static Tauri updater
manifests, while retaining key and signature for private broker use.
The endpoint must be reachable from this machine. The credentials must allow
GetObject and conditional PutObject on the private release bucket.
Targets: linux, windows, darwin. Architectures: x86_64, i686, aarch64, armv7.
Each invocation makes one platform available. A new version starts a new
platform list; publish every platform for that version. Existing entries for
the same version are retained. Older versions cannot replace the manifest.
Concurrent manifest updates use ETag preconditions: on conflict, retry the
command. The S3 service must enforce conditional PutObject requests.
Failed uploads or conflicts can leave unreferenced objects in the bucket.
`;

function validVersion(value) {
  if (typeof value !== 'string' || value.length > 128) return false;
  const match = versionPattern.exec(value);
  return !!match && !(match[4]?.split('.').some((part) => /^\d+$/.test(part) && part.length > 1 && part[0] === '0'));
}

function compareVersions(left, right) {
  const a = versionPattern.exec(left);
  const b = versionPattern.exec(right);
  const compareNumbers = (x, y) => x.length === y.length ? (x < y ? -1 : x > y ? 1 : 0) : (x.length < y.length ? -1 : 1);
  for (let i = 1; i <= 3; i++) {
    const order = compareNumbers(a[i], b[i]);
    if (order) return order;
  }
  if (!a[4] || !b[4]) return a[4] ? -1 : b[4] ? 1 : 0;
  const aParts = a[4].split('.');
  const bParts = b[4].split('.');
  for (let i = 0; i < Math.min(aParts.length, bParts.length); i++) {
    const x = aParts[i];
    const y = bParts[i];
    const xNumeric = /^\d+$/.test(x);
    const yNumeric = /^\d+$/.test(y);
    const order = xNumeric && yNumeric ? compareNumbers(x, y)
      : xNumeric !== yNumeric ? (xNumeric ? -1 : 1)
        : x < y ? -1 : x > y ? 1 : 0;
    if (order) return order;
  }
  return aParts.length < bParts.length ? -1 : aParts.length > bParts.length ? 1 : 0;
}

function validKey(value) {
  return typeof value === 'string' && !!value.trim() && value.length <= 1024
    && !/[\x00-\x1f\x7f]/.test(value) && !/(?:^|\/)\.{1,2}(?:\/|$)/.test(value);
}

function validSignature(value) {
  if (typeof value !== 'string' || value.length > 16384) return false;
  const signature = value.trim();
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(signature)) return false;
  const decoded = Buffer.from(signature, 'base64');
  if (decoded.toString('base64').replace(/=+$/, '') !== signature.replace(/=+$/, '')) return false;
  const lines = decoded.toString('utf8').trimEnd().split(/\r?\n/);
  if (lines.length !== 4 || !lines[0].startsWith('untrusted comment:') || !lines[2].startsWith('trusted comment:')) return false;
  const validLine = (line, length) => /^[A-Za-z0-9+/]+={0,2}$/.test(line)
    && Buffer.from(line, 'base64').length === length
    && Buffer.from(line, 'base64').toString('base64').replace(/=+$/, '') === line.replace(/=+$/, '');
  return validLine(lines[1], 74) && validLine(lines[3], 64);
}
function validDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match) return false;
  const [, year, month, day, hour, minute, second, zone] = match;
  const days = [31, Number(year) % 4 === 0 && (Number(year) % 100 !== 0 || Number(year) % 400 === 0) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return Number(month) >= 1 && Number(month) <= 12 && Number(day) >= 1 && Number(day) <= days[Number(month) - 1]
    && Number(hour) <= 23 && Number(minute) <= 59 && Number(second) <= 59
    && (zone === 'Z' || (Number(zone.slice(1, 3)) <= 23 && Number(zone.slice(4, 6)) <= 59));
}

function parseAbsoluteUrl(value) {
  if (typeof value !== 'string' || !value || value.length > 4096 || value !== value.trim()
    || /[\x00-\x20\x7f?#\\]/.test(value) || !/^https?:\/\//i.test(value)) return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const authority = value.slice(value.indexOf('://') + 3).split('/', 1)[0];
  if (!authority || authority.includes('@') || !['http:', 'https:'].includes(url.protocol)
    || url.username || url.password || url.search || url.hash) return null;
  return url;
}

function normalizePublicBaseUrl(value) {
  if (value === undefined) return undefined;
  const url = parseAbsoluteUrl(value);
  if (!url || value.length > 2048) throw new Error('Invalid S3_PUBLIC_BASE_URL');
  return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
}

function validUrl(value) {
  return !!parseAbsoluteUrl(value);
}

function validateManifest(manifest) {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest) || !validVersion(manifest.version)
    || typeof manifest.notes !== 'string' || manifest.notes.length > 65536 || !validDate(manifest.pub_date)
    || !manifest.platforms || typeof manifest.platforms !== 'object' || Array.isArray(manifest.platforms)) throw new Error('Invalid manifest');
  for (const [platform, entry] of Object.entries(manifest.platforms)) {
    const separator = platform.indexOf('-');
    if (!targets.has(platform.slice(0, separator)) || !architectures.has(platform.slice(separator + 1))
      || !entry || typeof entry !== 'object' || Array.isArray(entry) || !validKey(entry.key) || !validSignature(entry.signature)
      || (entry.url !== undefined && !validUrl(entry.url))) throw new Error('Invalid manifest');
  }
  return manifest;
}

async function readManifest(client, bucket, manifestKey) {
  let response;
  try {
    response = await client.send(new GetObjectCommand({ Bucket: bucket, Key: manifestKey }));
  } catch (error) {
    if (error?.name === 'NoSuchKey') return null;
    throw error;
  }
  if (!response.Body || !response.ETag || (response.ContentLength !== undefined && response.ContentLength > 1048576)) throw new Error('Invalid manifest');
  let size = 0;
  const chunks = [];
  for await (const chunk of response.Body) {
    size += chunk.length;
    if (size > 1048576) throw new Error('Invalid manifest');
    chunks.push(chunk);
  }
  return { value: validateManifest(JSON.parse(Buffer.concat(chunks).toString('utf8'))), etag: response.ETag };
}


async function uploadArtifact(client, bucket, key, file, size) {
  const created = await client.send(new CreateMultipartUploadCommand({ Bucket: bucket, Key: key, ContentType: 'application/octet-stream' }));
  const uploadId = created.UploadId;
  if (!uploadId) throw new Error('Invalid multipart upload');
  try {
    const parts = [];
    for (let offset = 0, partNumber = 1; offset < size; offset += multipartPartSize, partNumber++) {
      const length = Math.min(multipartPartSize, size - offset);
      const buffer = Buffer.allocUnsafe(length);
      const { bytesRead } = await file.read(buffer, 0, length, offset);
      if (bytesRead !== length) throw new Error('Invalid artifact path');
      const result = await client.send(new UploadPartCommand({
        Bucket: bucket, Key: key, UploadId: uploadId, PartNumber: partNumber, Body: buffer, ContentLength: bytesRead
      }));
      if (!result.ETag) throw new Error('Invalid multipart upload');
      parts.push({ ETag: result.ETag, PartNumber: partNumber });
    }
    await client.send(new CompleteMultipartUploadCommand({ Bucket: bucket, Key: key, UploadId: uploadId, MultipartUpload: { Parts: parts } }));
  } catch (error) {
    try { await client.send(new AbortMultipartUploadCommand({ Bucket: bucket, Key: key, UploadId: uploadId })); } catch {}
    throw error;
  }
}
export async function publishRelease({ client, bucket, manifestKey, artifact, signaturePath, version, target, arch, notes, publicBaseUrl }) {
  const baseUrl = normalizePublicBaseUrl(publicBaseUrl !== undefined ? publicBaseUrl : (process.env.S3_PUBLIC_BASE_URL || undefined));
  if (!bucket || !validKey(manifestKey) || !validVersion(version) || !targets.has(target) || !architectures.has(arch)
    || typeof artifact !== 'string' || !artifact || typeof signaturePath !== 'string' || !signaturePath
    || (notes !== undefined && (typeof notes !== 'string' || notes.length > 65536))) throw new Error('Invalid release input');
  const name = basename(artifact);
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._-]*$/.test(name) || name.endsWith(' ') || name.endsWith('.sig')) throw new Error('Invalid artifact path');
  const signatureStat = await statFile(signaturePath);
  if (!signatureStat.isFile() || signatureStat.size > 16384) throw new Error('Invalid signature');
  const signatureFile = await readFile(signaturePath, 'utf8');
  if (!validSignature(signatureFile)) throw new Error('Invalid signature');
  const file = await open(artifact, 'r');
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size === 0) throw new Error('Invalid artifact path');
    const existing = await readManifest(client, bucket, manifestKey);
    const order = existing ? compareVersions(version, existing.value.version) : 1;
    if (order < 0) throw new Error('Cannot publish an older version than the current manifest');
    const sameVersion = order === 0;
    const platform = `${target}-${arch}`;
    const key = `releases/${version}/${platform}/${randomUUID()}/${name}`;
    if (!validKey(key) || key === manifestKey || `${key}.sig` === manifestKey) throw new Error('Invalid artifact path');
    const entry = { key, signature: signatureFile.trim() };
    if (baseUrl) entry.url = `${baseUrl}/${key.split('/').map(encodeURIComponent).join('/')}`;
    const manifest = validateManifest({
      version,
      notes: notes ?? (sameVersion ? existing.value.notes : ''),
      pub_date: sameVersion ? existing.value.pub_date : new Date().toISOString(),
      platforms: { ...(sameVersion ? existing.value.platforms : {}), [platform]: entry }
    });
    const manifestBody = JSON.stringify(manifest);
    if (Buffer.byteLength(manifestBody) > 1048576) throw new Error('Invalid manifest');
    await uploadArtifact(client, bucket, key, file, stat.size);
    await client.send(new PutObjectCommand({ Bucket: bucket, Key: `${key}.sig`, Body: signatureFile, ContentType: 'text/plain', IfNoneMatch: '*' }));
    await client.send(new PutObjectCommand({ Bucket: bucket, Key: manifestKey, Body: manifestBody, ContentType: 'application/json', ...(existing ? { IfMatch: existing.etag } : { IfNoneMatch: '*' }) }));
    return manifest;
  } finally {
    await file.close();
  }
}

export function parseArgs(args) {
  const names = { '--artifact': 'artifact', '--signature': 'signaturePath', '--version': 'version', '--target': 'target', '--arch': 'arch', '--notes': 'notes' };
  const result = {};
  for (let i = 0; i < args.length; i += 2) {
    const name = names[args[i]];
    const value = args[i + 1];
    if (!name || Object.hasOwn(result, name) || value === undefined || value.startsWith('--')) throw new Error('Invalid arguments');
    result[name] = value;
  }
  if (['artifact', 'signaturePath', 'version', 'target', 'arch'].some((name) => !result[name])) throw new Error('Missing arguments');
  return result;
}

function required(name) {
  const value = process.env[name];
  if (!value?.trim()) throw new Error(`Missing ${name}`);
  return value;
}

async function main() {
  if (process.argv.length === 3 && process.argv[2] === '--help') { console.log(usage); return; }
  const options = parseArgs(process.argv.slice(2));
  const endpoint = new URL(required('S3_ENDPOINT'));
  if (!['http:', 'https:'].includes(endpoint.protocol) || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) throw new Error('Invalid S3_ENDPOINT');
  const credentials = { accessKeyId: required('S3_ACCESS_KEY_ID'), secretAccessKey: required('S3_SECRET_ACCESS_KEY') };
  if (process.env.S3_SESSION_TOKEN) credentials.sessionToken = process.env.S3_SESSION_TOKEN;
  const client = new S3Client({ endpoint: endpoint.toString(), region: required('S3_REGION'), credentials, forcePathStyle: true, maxAttempts: 1 });
  try {
    await publishRelease({ client, bucket: required('S3_BUCKET'), manifestKey: required('S3_MANIFEST_KEY'), publicBaseUrl: process.env.S3_PUBLIC_BASE_URL || undefined, ...options });
    console.log('Release published');
  } finally {
    client.destroy();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    if (error instanceof Error && /^(Missing (S3_ENDPOINT|S3_REGION|S3_BUCKET|S3_ACCESS_KEY_ID|S3_SECRET_ACCESS_KEY|S3_MANIFEST_KEY|arguments)|Invalid (S3_ENDPOINT|S3_PUBLIC_BASE_URL|arguments|release input|artifact path|signature|manifest))$/.test(error.message)) console.error(error.message);
    else console.error('Release publication failed; check inputs, storage access, and concurrent updates');
    process.exitCode = 1;
  });
}
