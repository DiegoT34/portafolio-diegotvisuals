import test from 'node:test';
import assert from 'node:assert/strict';
import {
  translationRows,
  sectionProgress,
  collectPendingTexts,
  pendingCounts,
  translateWithConfirm,
} from '../estudio-x7k2/translations-data.js';

const i18n = {
  es: {
    hero: { label: 'Presentación', rolesText: 'Fotógrafo · Editor de video' },
    work: { categories: { bodas: 'Bodas' } },
    a11y: { skip: 'Saltar al contenido' },
    worksAlts: { 'mg-0004': 'Niño con uniforme de béisbol señalando a cámara' },
  },
  en: {
    hero: { label: 'Presentation', rolesText: 'Fotógrafo · Editor de video' },
    work: { categories: { bodas: 'Bodas' } },
    a11y: { skip: 'Saltar al contenido' },
    worksAlts: { 'mg-0004': '' },
  },
  pt: {},
};

test('translationRows excluye a11y y respeta la regla de pendientes', () => {
  const rows = translationRows(i18n, { lang: 'en', onlyPending: true });
  assert.deepEqual(rows.map((row) => row.path), ['hero.rolesText']);
  assert.equal(rows[0].section, 'hero');
  assert.ok(!rows.some((row) => row.path.startsWith('a11y.')));
});

test('translationRows en modo fotos usa la regla de alts', () => {
  const rows = translationRows(i18n, { lang: 'en', mode: 'fotos', onlyPending: true });
  assert.deepEqual(rows.map((row) => row.path), ['worksAlts.mg-0004']);
});

test('translationRows filtra por sección y búsqueda sin acentos', () => {
  const rows = translationRows(i18n, { lang: 'en', section: 'hero', query: 'presentacion', onlyPending: false });
  assert.deepEqual(rows.map((row) => row.path), ['hero.label']);
});

test('translateWithConfirm cancela sin llamar a la API ni al store', async () => {
  let called = false;
  const dialog = {
    querySelector: (selector) => (selector === '#ai-go' ? { addEventListener() {}, disabled: false } : null),
    addEventListener() {},
    showModal() {},
    close() {},
  };
  const result = await translateWithConfirm({
    texts: ['Hola'],
    target: 'EN',
    api: { aiTranslate: async () => { called = true; return { translations: [] }; } },
    store: { update() { called = true; } },
    apply() {},
    createDialog: () => dialog,
    confirm: () => false,
  });
  assert.equal(result, false);
  assert.equal(called, false);
});

test('la confirmación tiene un botón Cancelar que cierra el diálogo', async () => {
  let cancelHandler = null;
  let closed = false;
  const cancelButton = { addEventListener: (_event, handler) => { cancelHandler = handler; } };
  const dialog = {
    querySelector: (selector) => {
      if (selector === 'button[value=cancel]') return cancelButton;
      if (selector === '#ai-go') return { addEventListener() {}, disabled: false };
      if (selector === '#ai-body') return { append() {} };
      return null;
    },
    addEventListener() {},
    showModal() {},
    close() { closed = true; },
  };
  translateWithConfirm({
    texts: ['Hola'],
    target: 'EN',
    api: { aiTranslate: async () => ({ translations: [] }) },
    store: { update() {} },
    apply() {},
    createDialog: () => dialog,
    confirm: () => true,
  });
  assert.equal(typeof cancelHandler, 'function');
  cancelHandler();
  assert.equal(closed, true);
});

test('pendingCounts cuenta pendientes reales desde el store', () => {
  const data = {
    es: { hero: { a: 'Texto largo en español' }, worksAlts: { x: 'Alt de ejemplo', y: 'corto' } },
    en: { hero: { a: 'Texto largo en español' }, worksAlts: { x: '', y: 'corto' } },
    pt: { hero: { a: 'Traducido' }, worksAlts: { x: 'Alt de ejemplo', y: 'corto' } },
  };
  assert.deepEqual(pendingCounts(data), { en: 2, pt: 1 });
});

test('collectPendingTexts devuelve solo lo pendiente por idioma', () => {
  const i18n = {
    es: { hero: { a: 'Texto largo en español', b: 'Corto' }, worksAlts: { x: 'Alt de ejemplo' } },
    en: { hero: { a: 'Texto largo en español', b: 'Short' }, worksAlts: { x: '' } },
    pt: { hero: { a: 'Traduzido', b: 'Corto' }, worksAlts: { x: 'Alt de ejemplo' } },
  };
  const en = collectPendingTexts(i18n, 'en');
  const pt = collectPendingTexts(i18n, 'pt');
  assert.deepEqual(en.paths, ['hero.a', 'worksAlts.x']);
  assert.deepEqual(en.texts, ['Texto largo en español', 'Alt de ejemplo']);
  assert.deepEqual(pt.paths, ['worksAlts.x']);
  assert.deepEqual(pt.texts, ['Alt de ejemplo']);
});

test('sectionProgress cuenta traducidos de toda la sección aunque solo se vean pendientes', () => {
  assert.deepEqual(sectionProgress(i18n, { lang: 'en', section: 'hero' }), {
    translated: 1,
    total: 2,
  });
});
