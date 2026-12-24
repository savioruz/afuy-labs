// Outbound HTTP for research: public http(s) hosts only, with size and time limits.
import dns from 'node:dns/promises';
import net from 'node:net';
import { AppError } from '../../shared/errors.ts';
import { t } from '../../shared/i18n.ts';

export const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AfuyLabs/0.2';
const TIMEOUT = 15_000;
const PAGE_BYTES = 2_000_000;
const IMAGE_BYTES = 12_000_000;

const privateHosts = new net.BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16]
] as const) {
  privateHosts.addSubnet(address, prefix, 'ipv4');
}
for (const [address, prefix] of [
  ['::', 127],
  ['fc00::', 7],
  ['fe80::', 10]
] as const)
  privateHosts.addSubnet(address, prefix, 'ipv6');

async function assertPublic(url: URL) {
  if (!/^https?:$/.test(url.protocol)) throw new AppError('errors.research.schemeOnly');
  const addresses = await dns.lookup(url.hostname.replace(/^\[|\]$/g, ''), { all: true });
  if (addresses.some(({ address, family }) => privateHosts.check(address, family === 6 ? 'ipv6' : 'ipv4')))
    throw new AppError('errors.research.localBlocked');
}

/** GET a public URL. Every redirect hop is checked, so a public page cannot point inside the network. */
async function getPublic(raw: string, accept: string): Promise<Response> {
  let url = new URL(raw);
  for (let hop = 0; hop < 6; hop += 1) {
    await assertPublic(url);
    const res = await fetch(url, { headers: { 'user-agent': UA, accept }, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT) });
    const location = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && location) {
      url = new URL(location, url);
      continue;
    }
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`.trim());
    return res;
  }
  throw new AppError('errors.research.tooManyRedirects');
}

/** Read at most `limit` bytes of a body. `complete` is false when there was more. */
async function readUpTo(res: Response, limit: number): Promise<{ bytes: Buffer; complete: boolean }> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body ?? []) {
    chunks.push(chunk);
    size += chunk.byteLength;
    if (size > limit) return { bytes: Buffer.concat(chunks).subarray(0, limit), complete: false };
  }
  return { bytes: Buffer.concat(chunks), complete: true };
}

export async function getPage(url: string): Promise<{ body: string; type: string; url: string }> {
  const res = await getPublic(url, 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5');
  const { bytes } = await readUpTo(res, PAGE_BYTES);
  return { body: bytes.toString('utf8'), type: res.headers.get('content-type') ?? '', url: res.url || url };
}

const IMAGE_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Download one photo. Formats the film page cannot decode are refused. */
export async function getImage(url: string): Promise<{ bytes: Buffer; ext: string }> {
  const res = await getPublic(url, 'image/webp,image/png,image/jpeg');
  const type = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  const ext = IMAGE_EXT[type];
  if (!ext) throw new AppError('errors.research.badImage', { type: type || t('errors.research.noType') });
  const { bytes, complete } = await readUpTo(res, IMAGE_BYTES);
  if (!complete) throw new AppError('errors.research.imageTooBig');
  return { bytes, ext };
}

/** JSON request to a configured provider; those may live on the local network. */
export async function requestJson<T>(
  url: string,
  { headers = {}, body, timeout = 40_000 }: { headers?: Record<string, string>; body?: object; timeout?: number } = {}
): Promise<T> {
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: { accept: 'application/json', 'user-agent': UA, ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeout)
  });
  if (!res.ok)
    throw new Error(
      `${res.status} ${(await res.text().catch(() => ''))
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 160)}`.trim()
    );
  return (await res.json()) as T;
}
