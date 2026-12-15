// Byte-serving for finished media. Range requests let <video> seek without
// reading the whole file; Node streams convert to web streams for Response.
import fs from 'node:fs';
import { Readable } from 'node:stream';
import { t } from './i18n.ts';

export function serveFile(full: string, type: string, request: Request) {
  const stat = fs.statSync(full);
  const size = stat.size;
  const headers = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'no-store' };
  const range = request.headers.get('range');

  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (match) {
      let start = match[1] === '' ? null : Number(match[1]);
      let end = match[2] === '' ? null : Number(match[2]);
      if (start === null && end === null) return new Response(t('errors.file.rangeInvalid'), { status: 416 });
      if (start === null) {
        start = Math.max(0, size - (end ?? 0));
        end = size - 1;
      } else if (end === null) {
        end = size - 1;
      }
      if (start > end || start >= size) {
        return new Response(t('errors.file.rangeOutside'), { status: 416, headers: { 'content-range': `bytes */${size}` } });
      }
      end = Math.min(end, size - 1);
      return new Response(Readable.toWeb(fs.createReadStream(full, { start, end })) as ReadableStream, {
        status: 206,
        headers: {
          ...headers,
          'content-range': `bytes ${start}-${end}/${size}`,
          'content-length': String(end - start + 1)
        }
      });
    }
  }

  return new Response(Readable.toWeb(fs.createReadStream(full)) as ReadableStream, {
    headers: { ...headers, 'content-length': String(size) }
  });
}
