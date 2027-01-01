import assert from 'node:assert/strict';
import { test } from 'node:test';
import { styleContract } from '../src/internal/modules/authoring/prompt.ts';
import { toStyleMetadata } from '../src/internal/modules/styles/dto.ts';
import { STYLE_EXAMPLES } from '../src/internal/modules/styles/examples.ts';
import { countStyles, findExampleStyle, insertStyle, listStyles } from '../src/internal/modules/styles/repository.ts';
import { createVersion, ensureStyleExamples, styleWithVersions } from '../src/internal/modules/styles/service.ts';

// The test adds a stand-in library style, so it only runs on an empty temporary studio, never on a real one.
const skip = process.env.STUDIO_DATA && countStyles() === 0 ? false : 'needs an empty STUDIO_DATA; run bun run test:unit';

const exampleKeys = () =>
  listStyles({})
    .flatMap((style) => style.example_key ?? [])
    .sort();

test('studio examples need no library, and the forked one waits for its base style', { skip }, () => {
  ensureStyleExamples();
  assert.deepEqual(exampleKeys(), ['cartoon-world', 'layered-cartoon', 'stickman-notebook']);
  for (const key of exampleKeys()) {
    const detail = styleWithVersions(findExampleStyle(key)!.id)!;
    assert.equal(detail.style.origin, 'custom');
    assert.equal(detail.style.source_style_id, null);
    // The studio's own work must not claim the library's origin or licence.
    assert.deepEqual([detail.style.source_url, detail.style.license, detail.style.attribution], [null, null, null]);
    assert.equal(detail.content, STYLE_EXAMPLES.find((example) => example.key === key)!.content);
  }

  ensureStyleExamples();
  assert.equal(countStyles(), 3);

  const base = insertStyle(toStyleMetadata('scifi-toon', { en: 'Sci-fi Toon', category_en: 'Cartoons' }, null));
  ensureStyleExamples();
  assert.equal(findExampleStyle('everyday-toon'), undefined, 'a base without a version cannot be forked');

  const baseVersion = createVersion(base, '# Sci-fi Toon\n', 'import');
  ensureStyleExamples();
  ensureStyleExamples();
  assert.deepEqual(exampleKeys(), ['cartoon-world', 'everyday-toon', 'layered-cartoon', 'stickman-notebook']);
  const toon = styleWithVersions(findExampleStyle('everyday-toon')!.id)!;
  assert.equal(toon.style.source_style_id, base);
  assert.equal(toon.style.category, 'Cartoons');
  assert.equal(toon.style.license, 'CC BY-NC 4.0');
  assert.deepEqual(
    toon.versions.map((version) => version.source_version_id),
    [baseVersion]
  );
});

test('film agents receive every chapter of the examples', () => {
  for (const { key, content } of STYLE_EXAMPLES) assert.equal(styleContract(content, 9_000), content.trim(), key);
  const world = STYLE_EXAMPLES.find((example) => example.key === 'cartoon-world');
  assert.ok(world && world.name === 'Cartoon World 3D' && world.base === null && world.category === 'Cartoons');
  const layered = STYLE_EXAMPLES.find((example) => example.key === 'layered-cartoon');
  assert.ok(layered && layered.content.includes('150 to 250') && layered.content.includes('30%'));
});
