import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addService,
  addServiceMedia,
  removeServiceMedia,
  moveServiceMedia,
  setServiceRotation,
} from '../estudio-x7k2/ops.js';
import { validateContent } from '../scripts/studio/validate.mjs';

const content = () => ({
  manifest: { schemaVersion: 1 },
  site: {},
  works: { categories: [{ id: 'todo' }], items: [] },
  reels: [],
  services: [{ id: 's1', media: [{ type: 'image', slug: 'a' }] }],
  bestWorks: [],
  skills: { tools: [], softSkills: [] },
  i18n: {
    es: {
      services: { items: { s1: { tags: ['A', 'B'], media: ['A'] } } },
      worksAlts: {},
    },
    en: {
      services: { items: { s1: { tags: ['A', 'B'], media: ['A'] } } },
      worksAlts: {},
    },
    pt: {
      services: { items: { s1: { tags: ['A', 'B'], media: ['A'] } } },
      worksAlts: {},
    },
  },
});

test('addService crea textos y media vacíos coherentes', () => {
  const data = content();
  addService(data, { id: 's2', title: 'Nuevo', short: 'Nuevo', description: 'Texto', tags: ['A'] });
  assert.equal(data.services.length, 2);
  assert.deepEqual(data.i18n.es.services.items.s2.tags, ['A']);
  assert.deepEqual(data.i18n.pt.services.items.s2.media, []);
});

test('las operaciones de media mantienen el alt alineado', () => {
  const data = content();
  addServiceMedia(data, 's1', { type: 'image', slug: 'b' });
  assert.equal(data.services[0].media.length, 2);
  assert.equal(data.i18n.en.services.items.s1.media.length, 2);
  moveServiceMedia(data, 's1', 1, 0);
  assert.equal(data.services[0].media[0].slug, 'b');
  removeServiceMedia(data, 's1', 0);
  assert.equal(data.services[0].media[0].slug, 'a');
  assert.equal(data.i18n.es.services.items.s1.media.length, 1);
});

test('setServiceRotation valida las formas', () => {
  const data = content();
  setServiceRotation(data, 's1', { range: [2000, 3000] });
  assert.deepEqual(data.services[0].rotate, { range: [2000, 3000] });
});

test('validateContent detecta tags desparejados y rotación inválida', () => {
  const data = content();
  data.i18n.en.services.items.s1.tags = ['A'];
  data.services[0].rotate = { range: [5000, 1000] };
  const { errors } = validateContent({
    content: data,
    library: { images: [{ slug: 'a' }] },
    fileExists: () => true,
  });
  assert.ok(errors.some((error) => /tags/i.test(error.message)));
  assert.ok(errors.some((error) => /rotación/i.test(error.message)));
});
