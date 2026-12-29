import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashtagsOf, parseLink } from '../src/internal/modules/links/dto.ts';
import { AppError } from '../src/internal/shared/errors.ts';

test('video links are accepted with or without https, channels and other sites refused', () => {
  const tt = parseLink('tiktok.com/@motoharian/video/123456?is_from_webapp=1');
  assert.equal(tt.platform, 'tiktok');
  assert.equal(tt.author, 'motoharian');
  assert.equal(new URL(tt.url).search, '');

  const yt = parseLink('https://youtube.com/shorts/dQw4w9WgXcQ?feature=share');
  assert.equal(yt.platform, 'youtube');
  assert.equal(yt.videoId, 'dQw4w9WgXcQ');
  assert.equal(yt.url, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(parseLink('https://youtu.be/dQw4w9WgXcQ').videoId, 'dQw4w9WgXcQ');

  const fail = (value: string, key: string) =>
    assert.throws(
      () => parseLink(value),
      (error: unknown) => error instanceof AppError && error.key === key
    );
  fail('https://www.youtube.com/@channel', 'errors.links.youtubeVideoOnly');
  fail('https://instagram.com/reel/abc', 'errors.links.unsupported');
  fail('', 'errors.links.empty');
});

test('hashtags are pulled once, without the hash, and keep unicode letters', () => {
  assert.deepEqual(hashtagsOf('CBR250RR drag #otomotif #drag201 #otomotif #fyp #速い'), ['otomotif', 'drag201', 'fyp', '速い']);
});
