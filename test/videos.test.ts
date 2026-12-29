import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCreateVideo, readVideoForm, PHOTO_MAX } from '../src/internal/modules/videos/dto.ts';
import { AppError } from '../src/internal/shared/errors.ts';

function videoForm(extra: [string, string | File][] = []): FormData {
  const form = new FormData();
  form.set('title', 'CBR250RR drag');
  form.set('brief', 'Cerita singkat tentang drag bike 201 meter.');
  form.set('styleId', '22');
  form.set('presetId', '1');
  form.set('duration', '30');
  for (const [key, value] of extra) form.append(key, value);
  return form;
}
const parse = (form: FormData) => parseCreateVideo(readVideoForm(form), form);
const png = (bytes = 1000, name = 'foto.png') => new File([new Uint8Array(bytes)], name, { type: 'image/png' });
const failsWith = (form: FormData, key: string) =>
  assert.throws(
    () => parse(form),
    (error: unknown) => error instanceof AppError && error.key === key
  );

test('photo rows line up by row id: upload wins over link, empty rows are skipped', () => {
  const input = parse(
    videoForm([
      ['photoFile_0', png()],
      ['photoUrl_0', 'https://example.com/ignored.jpg'],
      ['photoCaption_0', 'Fotoku'],
      ['photoUrl_1', 'https://example.com/dua.jpg'],
      ['photoCaption_1', ''],
      ['photoUrl_2', ''],
      ['photoCaption_2', 'judul tanpa foto']
    ])
  );
  assert.equal(input.photos.length, 2);
  assert.equal(input.photos[0].file?.name, 'foto.png');
  assert.equal(input.photos[0].url, '');
  assert.equal(input.photos[0].caption, 'Fotoku');
  assert.equal(input.photos[1].file, null);
  assert.equal(input.photos[1].url, 'https://example.com/dua.jpg');
});

test('photos only from the user need at least one photo; web mode may have none', () => {
  failsWith(videoForm([['photoSource', 'user']]), 'errors.video.photosRequired');
  assert.equal(parse(videoForm()).photos.length, 0);
  assert.equal(parse(videoForm([['photoSource', 'web']])).photoSource, 'web');
});

test('photo limits, types and links are refused before anything is stored', () => {
  failsWith(videoForm([['photoFile_0', new File(['<svg/>'], 'a.svg', { type: 'image/svg+xml' })]]), 'errors.video.photoType');
  failsWith(videoForm([['photoFile_0', png(10 * 1024 * 1024 + 1)]]), 'errors.video.photoSize');
  failsWith(videoForm([['photoUrl_0', 'ftp://example.com/a.jpg']]), 'errors.video.photoUrl');
  const many = Array.from({ length: PHOTO_MAX + 1 }, (_, i) => [`photoUrl_${i}`, `https://example.com/${i}.jpg`] as [string, string]);
  failsWith(videoForm(many), 'errors.video.photosMax');
  assert.equal(parse(videoForm(many.slice(0, PHOTO_MAX))).photos.length, PHOTO_MAX);
});
