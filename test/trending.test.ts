import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localDate } from '../src/internal/modules/trending/service.ts';
import { parseBatchClassification } from '../src/internal/modules/trending/prompt.ts';
import { parseTikTokDiscover, parseYouTubeShorts } from '../src/internal/modules/trending/parse.ts';

const discover = {
  video_results: [
    {
      position: 1,
      id: '1',
      link: 'https://www.tiktok.com/@a/video/1',
      description: 'Drag bike 201 meter #drag #otomotif #drag',
      duration: 12.4,
      plays: 1000,
      author: { username: 'a', nickname: 'A' },
      music: { id: 'm1', title: 'Song One', author: 'X', link: 'https://www.tiktok.com/music/m1', duration: 30 },
      hashtags: [{ name: 'drag', link: 'https://www.tiktok.com/tag/drag' }, { name: 'otomotif' }]
    },
    {
      position: 2,
      description: 'Another one',
      plays: 500,
      author: { username: 'b' },
      music: { id: 'm1', title: 'Song One', author: 'X' },
      hashtags: [{ name: 'otomotif' }, { name: 'fyp' }]
    }
  ]
};

test('TikTok Discover gives videos, songs ranked by use, and hashtags ranked by use', () => {
  const rows = parseTikTokDiscover(discover);
  const songs = rows.filter((row) => row.kind === 'song');
  const tags = rows.filter((row) => row.kind === 'hashtag');
  const videos = rows.filter((row) => row.kind === 'video');
  assert.equal(songs.length, 1);
  assert.equal(songs[0].rank, 1);
  assert.equal(songs[0].raw && (songs[0].raw as { uses: number }).uses, 2);
  assert.deepEqual(
    tags.map((tag) => tag.title),
    ['#otomotif', '#drag', '#fyp']
  );
  assert.equal(videos[0].title, 'Drag bike 201 meter #drag #otomotif #drag');
  assert.equal(videos[0].durationS, 12);
  assert.equal(rows[0].kind, 'song');
});

test('YouTube Shorts songs keep chart order and artists', () => {
  const rows = parseYouTubeShorts({
    chart_results: [
      { position: 1, title: 'Song A', artists: [{ name: 'One' }, { name: 'Two' }], views: 9000, link: 'https://www.youtube.com/watch?v=x' }
    ]
  });
  assert.deepEqual(
    rows.map((row) => [row.platform, row.kind, row.title, row.author, row.rank, row.plays]),
    [['youtube', 'song', 'Song A', 'One, Two', 1, 9000]]
  );
});

test('batch classification takes only known channel ids and ignores unknown items', () => {
  const mapped = parseBatchClassification(
    'Here you go: {"items":[{"id":1,"nicheId":3},{"id":2,"nicheId":99},{"id":3,"nicheId":null}]}',
    new Set([3])
  );
  assert.deepEqual(
    [...mapped.entries()],
    [
      [1, 3],
      [2, null],
      [3, null]
    ]
  );
  assert.throws(() => parseBatchClassification('no json here', new Set()));
});

test('local date is YYYY-MM-DD of the given day', () => {
  assert.equal(localDate(new Date(2026, 11, 5, 23, 30)), '2026-12-05');
});
