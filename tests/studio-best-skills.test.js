import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addCase,
  removeCase,
  moveCase,
  addTool,
  removeTool,
  addSoftSkill,
  removeSoftSkill,
  addArea,
  removeArea,
} from '../estudio-x7k2/ops.js';

const content = () => ({
  bestWorks: [{ id: 'a', slug: 'img-a', year: '2024' }],
  skills: {
    tools: [{ id: 't1', name: 'Tool', rank: 2, areaKey: 'area' }],
    aiTools: [],
    softSkills: ['soft'],
  },
  i18n: {
    es: {
      best: {
        items: {
          a: { title: 'A', category: 'C', client: 'X', description: 'D', tags: ['T'] },
        },
      },
      skills: { tools: { area: { area: 'Área' } }, soft: { soft: 'Soft' }, ai: {} },
    },
    en: {
      best: {
        items: {
          a: { title: 'A', category: 'C', client: 'X', description: 'D', tags: ['T'] },
        },
      },
      skills: { tools: { area: { area: 'Area' } }, soft: { soft: 'Soft' }, ai: {} },
    },
    pt: {
      best: {
        items: {
          a: { title: 'A', category: 'C', client: 'X', description: 'D', tags: ['T'] },
        },
      },
      skills: { tools: { area: { area: 'Área' } }, soft: { soft: 'Soft' }, ai: {} },
    },
  },
});

test('addCase y removeCase mantienen los textos', () => {
  const data = content();
  addCase(data, {
    id: 'b',
    slug: 'img-b',
    year: '2025',
    title: 'B',
    category: 'C',
    client: 'X',
    description: 'D',
    tags: ['T'],
  });
  assert.equal(data.bestWorks.at(-1).id, 'b');
  assert.equal(data.i18n.en.best.items.b.title, 'B');
  removeCase(data, 'a');
  assert.deepEqual(data.bestWorks.map((item) => item.id), ['b']);
  assert.equal(data.i18n.es.best.items.a, undefined);
});

test('moveCase reordena', () => {
  const data = content();
  addCase(data, {
    id: 'b',
    slug: 'img-b',
    year: '2025',
    title: 'B',
    category: 'C',
    client: 'X',
    description: 'D',
    tags: ['T'],
  });
  moveCase(data, 1, 0);
  assert.deepEqual(data.bestWorks.map((item) => item.id), ['b', 'a']);
});

test('addArea y addSoftSkill crean claves en los tres idiomas', () => {
  const data = content();
  addArea(data, { key: 'nueva', labels: { es: 'Nueva', en: 'New', pt: 'Nova' } });
  assert.equal(data.i18n.pt.skills.tools.nueva.area, 'Nova');
  addSoftSkill(data, { key: 'nueva-soft', labels: { es: 'Nueva', en: 'New', pt: 'Nova' } });
  assert.equal(data.i18n.en.skills.soft['nueva-soft'], 'New');
  addTool(data, { id: 't2', name: 'Otra', rank: 1, areaKey: 'nueva' });
  assert.equal(data.skills.tools.at(-1).id, 't2');
  removeTool(data, 't1');
  assert.deepEqual(data.skills.tools.map((tool) => tool.id), ['t2']);
  assert.throws(() => removeArea(data, 'nueva'), /en uso/);
  removeSoftSkill(data, 'nueva-soft');
  assert.equal(data.i18n.es.skills.soft['nueva-soft'], undefined);
});
