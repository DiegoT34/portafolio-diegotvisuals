import test from 'node:test';
import assert from 'node:assert/strict';
import { duplicateSlugs, filterWorkItems, workUsageMap } from '../estudio-x7k2/work-filters.js';

const items = [
  { slug: 'a', cat: 'bodas' },
  { slug: 'b', cat: 'retrato' },
  { slug: 'c', cat: 'bodas' },
  { slug: 'c', cat: 'bodas' },
];
const content = () => ({
  works: { items },
  services: [{ id: 's1', media: [{ type: 'image', slug: 'b' }] }],
  bestWorks: [],
  i18n: { es: {}, en: {}, pt: {} },
});

test('duplicateSlugs devuelve los slugs repetidos una sola vez', () => {
  assert.deepEqual(duplicateSlugs(items), ['c']);
});

test('workUsageMap cuenta usos no galería por slug', () => {
  const map = workUsageMap(content());
  assert.equal(map.b.services.length, 1);
  assert.equal(map.a.cases.length, 0);
});

test('filterWorkItems interseca categoría, chip y búsqueda', () => {
  const altTexts = { a: 'Boda de Ana', b: 'Retrato', c: 'Boda de Luis' };
  const usageMap = workUsageMap(content());
  const result = filterWorkItems({
    items,
    altTexts,
    usageMap,
    filter: 'bodas',
    sysFilter: 'sys:unused',
    query: 'luis',
  });
  assert.deepEqual(result.map((item) => item.slug), ['c', 'c']);
});

test('filterWorkItems combina búsqueda, categoría y filtros de sistema', () => {
  const altTexts = { a: 'Boda de Ana', b: 'Retrato', c: 'Boda de Luis' };
  const usageMap = workUsageMap(content());
  const base = { items, altTexts, usageMap };

  assert.deepEqual(
    filterWorkItems({ ...base, query: 'boda' }).map((item) => item.slug),
    ['a', 'c', 'c']
  );
  assert.deepEqual(
    filterWorkItems({ ...base, filter: 'bodas' }).map((item) => item.slug),
    ['a', 'c', 'c']
  );
  assert.deepEqual(
    filterWorkItems({ ...base, sysFilter: 'sys:missing-alt', altTexts: { a: 'Boda', b: '' } }).map(
      (item) => item.slug
    ),
    ['b', 'c', 'c']
  );
  assert.deepEqual(
    filterWorkItems({ ...base, sysFilter: 'sys:unused' }).map((item) => item.slug),
    ['a', 'c', 'c']
  );
  assert.deepEqual(
    filterWorkItems({ ...base, sysFilter: 'sys:duplicates' }).map((item) => item.slug),
    ['c', 'c']
  );
  assert.deepEqual(
    filterWorkItems({ ...base, filter: 'bodas', query: 'luis' }).map((item) => item.slug),
    ['c', 'c']
  );
});
