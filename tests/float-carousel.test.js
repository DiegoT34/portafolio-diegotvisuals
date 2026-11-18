import test from 'node:test';
import assert from 'node:assert/strict';
import {
  floatDefaults,
  floatConfig,
  selectFloatPhotos,
  duplicateForLoop,
} from '../js/data/float-carousel.js';

const library = {
  images: ['a', 'b', 'c', 'd'].map((slug) => ({
    slug,
    w: 1200,
    h: 800,
    file: `${slug}.jpg`,
    widths: [480, 1000, 1600],
    formats: ['avif', 'webp'],
    size: 100,
    mtimeMs: 1,
  })),
};
const works = [
  { slug: 'b', cat: 'retrato' },
  { slug: 'd', cat: 'bodas' },
];

test('floatConfig aplica defaults y normaliza límites', () => {
  assert.deepEqual(floatConfig({}), floatDefaults());
  const result = floatConfig({
    floatCarousel: {
      enabled: false,
      speed: 999,
      count: 0,
      size: 5,
      source: 'otro',
    },
  });
  assert.equal(result.enabled, false);
  assert.equal(result.speed, 180);
  assert.equal(result.count, 4);
  assert.equal(result.size, 64);
  assert.equal(result.source, 'library');
});

test('selectFloatPhotos baraja con rng inyectable y respeta slugs', () => {
  const config = { ...floatDefaults(), count: 3 };
  const result = selectFloatPhotos({ library, works, config, rng: () => 0.1 });
  assert.equal(result.length, 3);
  assert.equal(new Set(result.map((item) => item.slug)).size, 3);

  const curated = selectFloatPhotos({
    library,
    works,
    config: { ...config, slugs: ['b', 'inexistente', 'd'] },
    rng: () => 0.5,
  });
  assert.deepEqual(
    curated.map((item) => item.slug),
    ['b', 'd']
  );

  const repeated = selectFloatPhotos({
    library,
    works,
    config: { ...config, slugs: ['b', 'b', 'd', 'd'] },
    rng: () => 0.5,
  });
  assert.equal(new Set(repeated.map((item) => item.slug)).size, repeated.length);

  const onlyWorks = selectFloatPhotos({
    library,
    works,
    config: { ...config, source: 'works', count: 2 },
    rng: () => 0.1,
  });
  assert.deepEqual(
    onlyWorks.map((item) => item.slug),
    ['d', 'b']
  );
});

test('duplicateForLoop devuelve la misma secuencia dos veces', () => {
  const items = [{ slug: 'a' }, { slug: 'b' }];
  assert.deepEqual(duplicateForLoop(items), [...items, ...items]);
});
