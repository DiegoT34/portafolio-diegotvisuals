import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, moveItem, splitTitle, composeTitle, coverage, getAtPath, setAtPath, undoCountForIndex } from '../estudio-x7k2/state.js';
import { removeGalleryItem } from '../estudio-x7k2/ops.js';

test('update acepta label y undo lo devuelve', () => {
  const store = createStore({ site: { email: 'a' } });
  store.update('site', (site) => { site.email = 'b'; }, { label: 'Cambiar email' });
  assert.equal(store.history().at(-1)?.label, 'Cambiar email');
  assert.equal(store.undo(), 'Cambiar email');
  assert.equal(store.get().site.email, 'a');
});

test('undoCountForIndex calcula los pasos hasta un índice absoluto', () => {
  const store = createStore({ site: { email: 'a' } });
  ['b', 'c', 'd', 'e'].forEach((email) =>
    store.update('site', (site) => { site.email = email; }, { label: email })
  );
  const history = store.history();
  assert.equal(undoCountForIndex(history, 3), 1);
  assert.equal(undoCountForIndex(history, 0), 4);
  assert.equal(undoCountForIndex(history, 2), 2);
});

test('el store guarda, deshace y rehace', () => {
  const store = createStore({ site: { email: 'a' } });
  store.update('site', (site) => {
    site.email = 'b';
  });
  assert.equal(store.get().site.email, 'b');
  assert.equal(store.dirty(), true);
  store.undo();
  assert.equal(store.get().site.email, 'a');
  store.redo();
  assert.equal(store.get().site.email, 'b');
  store.markSaved();
  assert.equal(store.dirty(), false);
  assert.deepEqual(store.dirtyKeys(), []);
});

test('updateMany marca varias colecciones como sucias', () => {
  const store = createStore({
    manifest: { schemaVersion: 1 },
    works: { items: [] },
    i18n: { es: {} },
  });
  store.updateMany(['works', 'i18n'], (state) => {
    state.works.items.push({ slug: 'a' });
    state.i18n.es.a = 'A';
  });
  assert.deepEqual(store.dirtyKeys().sort(), ['i18n', 'works']);
  assert.equal(store.changes().works.items.length, 1);
  store.undo();
  assert.equal(store.get().works.items.length, 0);
  // manifest no se puede guardar: undo no debe marcarlo como cambio.
  assert.equal('manifest' in store.changes(), false);
});

test('moveItem reordena sin mutar el original', () => {
  const list = ['a', 'b', 'c'];
  assert.deepEqual(moveItem(list, 0, 2), ['b', 'c', 'a']);
  assert.deepEqual(list, ['a', 'b', 'c']);
});

test('splitTitle y composeTitle hacen round-trip', () => {
  const html = 'Trabajo que habla<br /><em>por sí solo</em>';
  const parts = splitTitle(html);
  assert.deepEqual(parts, { line1: 'Trabajo que habla', line2: 'por sí solo' });
  assert.equal(composeTitle(parts.line1, parts.line2), html);
});

test('coverage cuenta traducidos y pendientes', () => {
  const i18n = {
    es: { a: 'Hola', b: 'Mundo', c: { d: 'Texto' } },
    en: { a: 'Hello', b: 'Mundo', c: { d: '' } },
    pt: { a: 'Olá', b: 'Mundo', c: { d: 'Texto' } },
  };
  const result = coverage(i18n);
  assert.equal(result.es.total, 3);
  assert.equal(result.es.translated, 3);
  assert.equal(result.en.translated, 1);
  assert.equal(result.en.pending, 2);
  assert.equal(result.pt.pending, 2);
});

test('getAtPath lee rutas con puntos e índices', () => {
  const data = { hero: { rolesText: 'Fotógrafo' }, marquee: { roles: ['A', 'B'] } };
  assert.equal(getAtPath(data, 'hero.rolesText'), 'Fotógrafo');
  assert.equal(getAtPath(data, 'marquee.roles[1]'), 'B');
  assert.equal(getAtPath(data, 'hero.noExiste'), undefined);
});

test('setAtPath escribe y crea nodos intermedios sin borrar los demás', () => {
  const data = { hero: { rolesText: 'Fotógrafo' } };
  setAtPath(data, 'hero.rolesText', 'Photographer');
  setAtPath(data, 'worksAlts.mg-0004', 'Alt nuevo');
  assert.equal(data.hero.rolesText, 'Photographer');
  assert.equal(data.worksAlts['mg-0004'], 'Alt nuevo');
});

test('deshacer tras quitar una foto restaura works y alts', () => {
  const store = createStore({
    works: { items: [{ slug: 'a', cat: 'retrato' }] },
    i18n: {
      es: { worksAlts: { a: 'A' } },
      en: { worksAlts: { a: 'A' } },
      pt: { worksAlts: { a: 'A' } },
    },
  });
  store.updateMany(['works', 'i18n'], (next) => removeGalleryItem(next, 'a'));
  assert.equal(store.get().works.items.length, 0);
  store.undo();
  assert.equal(store.get().works.items[0].slug, 'a');
  assert.equal(store.get().i18n.es.worksAlts.a, 'A');
});
