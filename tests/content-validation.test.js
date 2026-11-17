import test from 'node:test';
import assert from 'node:assert/strict';
import manifest from '../content/manifest.json' with { type: 'json' };
import site from '../content/site.json' with { type: 'json' };
import works from '../content/works.json' with { type: 'json' };
import reels from '../content/reels.json' with { type: 'json' };
import services from '../content/services.json' with { type: 'json' };
import bestWorks from '../content/best-works.json' with { type: 'json' };
import skills from '../content/skills.json' with { type: 'json' };
import es from '../content/i18n/es.json' with { type: 'json' };
import en from '../content/i18n/en.json' with { type: 'json' };
import pt from '../content/i18n/pt.json' with { type: 'json' };
import library from '../content/library.json' with { type: 'json' };
import { validateContent } from '../scripts/studio/validate.mjs';

const base = () =>
  structuredClone({
    manifest,
    site,
    works,
    reels,
    services,
    bestWorks,
    skills,
    i18n: { es, en, pt },
  });

const run = (content = base(), options = {}) =>
  validateContent({ content, library, fileExists: () => true, ...options });

test('el contenido actual no tiene errores', () => {
  assert.deepEqual(run().errors, []);
});

test('detecta email y enlace de teléfono inválidos', () => {
  const content = base();
  content.site.email = 'no-es-email';
  content.site.phoneHref = '58424';
  const { errors } = run(content);
  assert.ok(errors.some((error) => error.path === 'site.email'));
  assert.ok(errors.some((error) => error.path === 'site.phoneHref'));
});

test('detecta slug duplicado y categoría inexistente', () => {
  const content = base();
  content.works.items.push({ ...content.works.items[0] });
  content.works.items[1].cat = 'inexistente';
  const { errors } = run(content);
  assert.ok(errors.some((error) => error.path.includes('works.items') && /duplicado/i.test(error.message)));
  assert.ok(errors.some((error) => /categoría/i.test(error.message)));
});

test('detecta referencias a imágenes y reels inexistentes', () => {
  const content = base();
  content.works.items[0].slug = 'no-existe';
  content.reels[0].src = '/video/no-existe.mp4';
  const { errors } = run(content, {
    fileExists: (value) => value !== '/video/no-existe.mp4',
  });
  assert.ok(errors.some((error) => error.path === 'works.items[0].slug'));
  assert.ok(errors.some((error) => error.path === 'reels[0].src'));
});

test('detecta diccionarios con forma distinta y placeholders perdidos', () => {
  const content = base();
  delete content.i18n.en.hero.titleAria;
  content.i18n.en.work.count.other = 'photos';
  const { errors } = run(content);
  assert.ok(errors.some((error) => error.path === 'i18n.en.hero.titleAria'));
  assert.ok(errors.some((error) => error.path === 'i18n.en.work.count.other'));
});

test('avisa de traducciones pendientes sin bloquear', () => {
  const content = base();
  content.i18n.en.work.lead = content.i18n.es.work.lead;
  const { errors, warnings } = run(content);
  assert.equal(errors.length, 0);
  assert.ok(warnings.some((warning) => warning.path === 'i18n.en.work.lead'));
});
