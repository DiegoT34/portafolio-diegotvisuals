import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPreflight } from '../scripts/studio/preflight.mjs';

const base = () => ({
  content: {
    manifest: { schemaVersion: 1 },
    site: {
      name: 'Diego',
      initials: 'DV',
      city: 'Madrid',
      email: 'a@b.com',
      phoneLabel: 'Tel',
      phoneHref: 'tel:+34123456789',
      whatsapp: 'https://wa.me/34',
      whatsappLabel: 'WhatsApp',
      instagram: 'https://instagram.com/x',
      instagramLabel: 'Instagram',
      cv: { es: '/cv/es.pdf', en: '/cv/en.pdf', pt: '/cv/pt.pdf' },
      stats: [
        { id: 'experience', value: 5, suffix: '+' },
        { id: 'projects', value: 20, suffix: '+' },
        { id: 'clients', value: 10, suffix: '+' },
      ],
    },
    works: { categories: [{ id: 'todo' }], items: [] },
    i18n: {
      es: { a: 'Texto de ejemplo suficientemente largo' },
      en: { a: 'Example text' },
      pt: { a: 'Texto exemplo' },
    },
  },
  library: { images: [] },
  status: { configured: true, remaining: 5, limit: 20 },
  dirtyKeys: [],
});

test('los checks llevan los paneles afectados', () => {
  const input = base();
  input.dirtyKeys = ['works'];
  const result = buildPreflight(input);
  assert.deepEqual(result.blocking.find((item) => item.id === 'unsaved').byPanel, ['trabajo']);
});

test('buildPreflight bloquea cambios sin guardar y remoto de GitHub ausente', () => {
  const input = base();
  input.dirtyKeys = ['works'];
  let result = buildPreflight(input);
  assert.ok(result.blocking.some((item) => item.id === 'unsaved'));

  const noRemote = base();
  noRemote.status = { configured: false, error: 'El proyecto no tiene remoto origin.' };
  result = buildPreflight(noRemote);
  assert.ok(result.blocking.some((item) => item.id === 'no-remote'));
});

test('buildPreflight avisa de traducciones y alts sin bloquear', () => {
  const input = base();
  input.content.i18n.en.a = input.content.i18n.es.a;
  const result = buildPreflight(input);
  assert.equal(result.blocking.length, 0);
  assert.ok(result.warnings.some((item) => item.id === 'same-as-es'));
  assert.ok(result.info.some((item) => item.id === 'site'));
  assert.ok(result.info.some((item) => item.id === 'git-sync'));
});

test('los avisos idénticos al ES no se cuentan dos veces', () => {
  const input = base();
  input.content.i18n.en.a = input.content.i18n.es.a;
  const result = buildPreflight(input);
  const translations = result.warnings.find((item) => item.id === 'translations');
  assert.equal(translations, undefined);
});

test('buildPreflight bloquea si falta un archivo en disco', () => {
  const input = base();
  input.content.works.items = [{ slug: 'mg-0004', cat: 'todo' }];
  input.library.images = [{ slug: 'mg-0004' }];
  ['es', 'en', 'pt'].forEach((lang) => {
    input.content.i18n[lang].worksAlts = { 'mg-0004': 'Niño con uniforme' };
  });
  const fileExists = (path) => path !== '/img/works/mg-0004-1000.webp';
  const result = buildPreflight({ ...input, fileExists });
  assert.ok(result.blocking.some((item) => item.id === 'validation'));
});
