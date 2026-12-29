import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseMusicIdea } from '../src/internal/modules/assist/dto.ts';
import { AppError } from '../src/internal/shared/errors.ts';

const styles = [{ id: 22, slug: 'brick', name: 'Brick Toy', category: '3D' }];
const topic = 'A night ride through neon rain that starts empty and fills with lit windows on every beat.';

test('music idea suggestion keeps one of the offered moods and resolves the style', () => {
  const parsed = parseMusicIdea(`{"topic":"${topic}","styleId":22,"mood":"Sad","reason":"Flat shapes cut well to the beat."}`, { styles });
  assert.deepEqual(parsed, { topic, styleId: 22, styleName: 'Brick Toy', mood: 'sad', reason: 'Flat shapes cut well to the beat.' });
  const bySlug = parseMusicIdea(`{"topic":"${topic}","styleId":"brick","mood":"dreamy"}`, { styles });
  assert.equal(bySlug.styleId, 22);
  assert.equal(bySlug.mood, null);
});

test('music idea suggestion refuses an unknown style and a too short topic', () => {
  assert.throws(
    () => parseMusicIdea(`{"topic":"${topic}","styleId":999}`, { styles }),
    (error: unknown) => error instanceof AppError && error.key === 'errors.model.styleMissing'
  );
  assert.throws(
    () => parseMusicIdea('{"topic":"short","styleId":22}', { styles }),
    (error: unknown) => error instanceof AppError && error.key === 'errors.model.badStory'
  );
});
