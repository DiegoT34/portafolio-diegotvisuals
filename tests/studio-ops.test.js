import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addCategory,
  addGalleryItem,
  removeGalleryItem,
  moveGalleryItem,
  swapGalleryItems,
  moveCategory,
  setGalleryCategory,
} from '../estudio-x7k2/ops.js';

const content = () => ({
  works: {
    categories: [{ id: 'todo' }, { id: 'retrato' }],
    items: [
      { slug: 'a', cat: 'retrato' },
      { slug: 'b', cat: 'retrato' },
    ],
  },
  i18n: {
    es: { worksAlts: { a: 'A', b: 'B' } },
    en: { worksAlts: { a: 'A', b: 'B' } },
    pt: { worksAlts: { a: 'A', b: 'B' } },
  },
});

test('addGalleryItem añade la foto y el alt en los tres idiomas', () => {
  const data = content();
  addGalleryItem(data, { slug: 'c', cat: 'retrato', altEs: 'C' });
  assert.equal(data.works.items.at(-1).slug, 'c');
  assert.equal(data.i18n.en.worksAlts.c, 'C');
  assert.equal(data.i18n.pt.worksAlts.c, 'C');
});

test('removeGalleryItem quita la foto y sus alts', () => {
  const data = content();
  removeGalleryItem(data, 'a');
  assert.deepEqual(data.works.items.map((item) => item.slug), ['b']);
  assert.equal(data.i18n.es.worksAlts.a, undefined);
});

test('moveGalleryItem y setGalleryCategory actualizan sin duplicar', () => {
  const data = content();
  moveGalleryItem(data, 0, 1);
  assert.deepEqual(data.works.items.map((item) => item.slug), ['b', 'a']);
  setGalleryCategory(data, ['a', 'b'], 'retrato');
  assert.ok(data.works.items.every((item) => item.cat === 'retrato'));
});

test('swapGalleryItems intercambia dos fotos sin desplazar las intermedias', () => {
  const data = content();
  data.works.items = ['a', 'b', 'c', 'd'].map((slug) => ({ slug, cat: 'retrato' }));
  swapGalleryItems(data, 0, 3);
  assert.deepEqual(
    data.works.items.map((item) => item.slug),
    ['d', 'b', 'c', 'a']
  );
  swapGalleryItems(data, 2, 2);
  assert.deepEqual(
    data.works.items.map((item) => item.slug),
    ['d', 'b', 'c', 'a']
  );
});

test('addCategory crea la categoría y su etiqueta en los tres idiomas', () => {
  const data = content();
  addCategory(data, { id: 'moda', label: 'Moda' });
  assert.deepEqual(data.works.categories.at(-1), { id: 'moda' });
  assert.equal(data.i18n.es.work.categories.moda, 'Moda');
  assert.equal(data.i18n.en.work.categories.moda, 'Moda');
  assert.equal(data.i18n.pt.work.categories.moda, 'Moda');
});

test('addCategory rechaza identificadores vacíos, inválidos o duplicados', () => {
  const data = content();
  assert.throws(() => addCategory(data, { id: '', label: 'X' }), /identificador/i);
  assert.throws(() => addCategory(data, { id: 'Mal Id', label: 'X' }), /identificador/i);
  assert.throws(() => addCategory(data, { id: 'retrato', label: 'Otra' }), /ya existe/i);
  assert.throws(() => addCategory(data, { id: 'todo', label: 'Otra' }), /ya existe/i);
  assert.equal(data.works.categories.length, 2);
});

test('moveCategory reordena y mantiene Todo en primera posición', () => {
  const data = content();
  data.works.categories.push({ id: 'moda' }, { id: 'urbano' });
  const ids = () => data.works.categories.map((category) => category.id);

  moveCategory(data, 2, 3);
  assert.deepEqual(ids(), ['todo', 'retrato', 'urbano', 'moda']);

  moveCategory(data, 3, 1);
  assert.deepEqual(ids(), ['todo', 'moda', 'retrato', 'urbano']);

  moveCategory(data, 0, 2);
  assert.deepEqual(ids(), ['todo', 'moda', 'retrato', 'urbano']);

  moveCategory(data, 2, 0);
  assert.deepEqual(ids(), ['todo', 'moda', 'retrato', 'urbano']);

  moveCategory(data, 5, 1);
  moveCategory(data, 1, 1);
  assert.deepEqual(ids(), ['todo', 'moda', 'retrato', 'urbano']);
});
