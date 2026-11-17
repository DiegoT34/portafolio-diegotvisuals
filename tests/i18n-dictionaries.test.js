import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import es from '../js/i18n/es.js';
import en from '../js/i18n/en.js';
import pt from '../js/i18n/pt.js';
import { getByPath } from '../js/i18n/core.js';
import { categories, works } from '../js/data/works.js';
import { services } from '../js/data/services.js';
import { bestWorks } from '../js/data/best-works.js';
import { tools, aiTools, softSkills } from '../js/data/skills.js';
import { verticalVideos } from '../js/data/videos.js';

const dictionaries = { es, en, pt };
const levelKey = (rank) => ({ 1: 'basic', 2: 'intermediate', 3: 'advanced' })[rank];

function shape(value) {
  if (Array.isArray(value)) return value.map(shape);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, shape(value[key])])
    );
  }
  return typeof value;
}

function walkStrings(value, path, output) {
  if (typeof value === 'string') {
    output.push([path, value]);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => walkStrings(item, `${path}[${index}]`, output));
    return;
  }
  if (value && typeof value === 'object') {
    Object.entries(value).forEach(([key, item]) =>
      walkStrings(item, path ? `${path}.${key}` : key, output)
    );
  }
}

test('los tres diccionarios tienen la misma forma', () => {
  assert.deepEqual(shape(en), shape(es));
  assert.deepEqual(shape(pt), shape(es));
});

test('ningún texto de interfaz está vacío', () => {
  Object.entries(dictionaries).forEach(([lang, dictionary]) => {
    const strings = [];
    walkStrings(dictionary, '', strings);
    strings.forEach(([path, value]) => {
      assert.ok(value.trim().length > 0, `${lang}.${path} está vacío`);
    });
  });
});

test('cada foto de la galería tiene alt en los tres idiomas', () => {
  Object.entries(dictionaries).forEach(([lang, dictionary]) => {
    works.forEach((work) => {
      const alt = dictionary.worksAlts[work.slug];
      assert.equal(typeof alt, 'string', `${lang}: falta worksAlts.${work.slug}`);
      assert.ok(alt.trim().length > 0, `${lang}: worksAlts.${work.slug} está vacío`);
    });
  });
});

test('categorías, servicios, casos, skills y reels tienen textos en los tres idiomas', () => {
  Object.entries(dictionaries).forEach(([lang, dictionary]) => {
    categories.forEach((category) => {
      assert.ok(dictionary.work.categories[category.id], `${lang}: categoría ${category.id}`);
    });

    services.forEach((service) => {
      const item = dictionary.services.items[service.id];
      assert.ok(item, `${lang}: servicio ${service.id}`);
      assert.equal(item.tags.length, service.tagCount, `${lang}: tags de ${service.id}`);
      assert.equal(item.media.length, service.media.length, `${lang}: media de ${service.id}`);
    });

    bestWorks.forEach((work) => {
      const item = dictionary.best.items[work.id];
      assert.ok(item, `${lang}: caso ${work.id}`);
      assert.equal(item.tags.length, 3, `${lang}: tags de ${work.id}`);
    });

    tools.forEach((tool) => {
      assert.ok(
        dictionary.skills.tools[tool.areaKey]?.area,
        `${lang}: área ${tool.areaKey}`
      );
      assert.ok(dictionary.skills.levels[levelKey(tool.rank)], `${lang}: nivel ${tool.rank}`);
    });

    aiTools.forEach((tool) => {
      assert.ok(dictionary.skills.levels[levelKey(tool.rank)], `${lang}: nivel IA ${tool.rank}`);
      if (tool.nameKey) assert.ok(dictionary.skills.ai[tool.nameKey], `${lang}: IA ${tool.nameKey}`);
    });

    softSkills.forEach((skill) => {
      assert.ok(dictionary.skills.soft[skill], `${lang}: soft skill ${skill}`);
    });

    verticalVideos.forEach((video) => {
      assert.ok(dictionary.reels.items[video.id], `${lang}: reel ${video.id}`);
    });
  });
});

test('cada clave data-i18n del HTML existe en los tres diccionarios', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const keys = [...html.matchAll(/data-i18n(?:-html|-attr)?="([^"]+)"/g)]
    .flatMap((match) => match[1].split(';'))
    .map((pair) => pair.split(':').pop().trim())
    .filter(Boolean);

  assert.ok(keys.length > 50, `index.html solo declara ${keys.length} claves i18n`);

  Object.entries(dictionaries).forEach(([lang, dictionary]) => {
    keys.forEach((key) => {
      assert.notEqual(getByPath(dictionary, key), undefined, `${lang}: falta ${key}`);
    });
  });
});
