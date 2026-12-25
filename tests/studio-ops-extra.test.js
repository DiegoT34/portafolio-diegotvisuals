import test from 'node:test';
import assert from 'node:assert/strict';
import {
  setBulkAlts,
  removeGalleryItems,
  countPhotoUsages,
  replacePhotoReferences,
  duplicateService,
  duplicateCase,
} from '../estudio-x7k2/ops.js';

const content = () => ({
  works: {
    items: [
      { slug: 'a', cat: 'bodas' },
      { slug: 'b', cat: 'bodas' },
      { slug: 'c', cat: 'retrato' },
    ],
  },
  i18n: {
    es: { worksAlts: { a: 'A', b: 'B', c: 'C' } },
    en: { worksAlts: { a: 'A', b: 'B', c: 'C' } },
    pt: { worksAlts: { a: 'A', b: 'B', c: 'C' } },
  },
});

test('setBulkAlts numera en orden de galería y copia a EN/PT solo si se pide', () => {
  const data = content();
  setBulkAlts(data, ['b', 'a'], 'Sesión de bodas');
  assert.equal(data.i18n.es.worksAlts.a, 'Sesión de bodas 1');
  assert.equal(data.i18n.es.worksAlts.b, 'Sesión de bodas 2');
  assert.equal(data.i18n.en.worksAlts.a, 'A');

  setBulkAlts(data, ['a'], 'Sesión', true);
  assert.equal(data.i18n.en.worksAlts.a, 'Sesión 1');
  assert.equal(data.i18n.pt.worksAlts.a, 'Sesión 1');
});

test('removeGalleryItems quita fotos y alts de los tres idiomas', () => {
  const data = content();
  removeGalleryItems(data, ['a', 'c']);
  assert.deepEqual(data.works.items.map((item) => item.slug), ['b']);
  assert.equal(data.i18n.es.worksAlts.a, undefined);
  assert.equal(data.i18n.pt.worksAlts.c, undefined);
});

test('countPhotoUsages cuenta y nombra galería, servicios y casos', () => {
  const data = content();
  data.services = [{ id: 'portrait', media: [{ type: 'image', slug: 'a' }] }];
  data.bestWorks = [{ id: 'concert', slug: 'a', year: '2024' }];
  assert.deepEqual(countPhotoUsages(data, 'a'), {
    gallery: 1,
    services: ['portrait'],
    cases: ['concert'],
  });
});

test('replacePhotoReferences mueve todos los usos y el alt en los tres idiomas', () => {
  const data = content();
  data.services = [
    { id: 'portrait', media: [{ type: 'image', slug: 'a' }, { type: 'image', slug: 'c' }] },
  ];
  data.bestWorks = [{ id: 'concert', slug: 'a', year: '2024' }];
  replacePhotoReferences(data, 'a', 'nuevo-slug');
  assert.ok(data.works.items.some((item) => item.slug === 'nuevo-slug'));
  assert.equal(data.services[0].media[0].slug, 'nuevo-slug');
  assert.equal(data.services[0].media[1].slug, 'c');
  assert.equal(data.bestWorks[0].slug, 'nuevo-slug');
  assert.equal(data.i18n.es.worksAlts['nuevo-slug'], 'A');
  assert.equal(data.i18n.es.worksAlts.a, undefined);
  assert.equal(data.i18n.pt.worksAlts['nuevo-slug'], 'A');
});

const contentWithItems = () => {
  const data = content();
  data.services = [
    { id: 'portrait', media: [{ type: 'image', slug: 'a' }], rotate: { range: [3000, 5000] } },
  ];
  data.bestWorks = [{ id: 'concert', slug: 'a', year: '2024' }];
  ['es', 'en', 'pt'].forEach((lang) => {
    data.i18n[lang].services = {
      items: { portrait: { title: 'Retrato', tags: ['A', 'B'], media: ['Uno'] } },
    };
    data.i18n[lang].best = {
      items: {
        concert: { title: 'Concierto', tags: ['Luz'], category: 'Evento', client: 'X', description: 'Y' },
      },
    };
  });
  return data;
};

test('duplicateService clona estructura, textos y medios justo después del original', () => {
  const data = contentWithItems();
  duplicateService(data, 'portrait', 'portrait-copia');
  assert.deepEqual(data.services.map((item) => item.id), ['portrait', 'portrait-copia']);
  assert.equal(data.services[0].media[0].slug, data.services[1].media[0].slug);
  assert.notEqual(data.services[0].media, data.services[1].media);
  assert.equal(data.i18n.es.services.items['portrait-copia'].title, 'Retrato (copia)');
  assert.equal(data.i18n.en.services.items['portrait-copia'].title, 'Retrato');
  assert.equal(data.i18n.es.services.items['portrait-copia'].media.length, 1);
});

test('duplicateCase clona el caso con id único y no comparte arrays', () => {
  const data = contentWithItems();
  duplicateCase(data, 'concert', 'concert-copia');
  assert.deepEqual(data.bestWorks.map((item) => item.id), ['concert', 'concert-copia']);
  assert.equal(data.i18n.es.best.items['concert-copia'].title, 'Concierto (copia)');
  assert.notEqual(data.i18n.es.best.items.concert.tags, data.i18n.es.best.items['concert-copia'].tags);
});
