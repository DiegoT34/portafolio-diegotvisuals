import test from 'node:test';
import assert from 'node:assert/strict';
import { createDraft } from '../estudio-x7k2/draft.js';

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
}

test('save/load/clear round-trip con timestamp', () => {
  const storage = memoryStorage();
  const draft = createDraft({ storage, now: () => 1000 });
  draft.save({ works: { items: [] } }, 0);
  assert.deepEqual(draft.load(), { savedAt: 1000, changes: { works: { items: [] } } });
  draft.clear();
  assert.equal(draft.load(), null);
});

test('flush escribe el borrador pendiente antes de salir', () => {
  const storage = memoryStorage();
  const draft = createDraft({ storage, now: () => 42 });
  draft.save({ works: { items: [] } }, 60000);
  assert.equal(draft.load(), null);
  draft.flush();
  assert.deepEqual(draft.load(), { savedAt: 42, changes: { works: { items: [] } } });
});

test('isNewer compara contra la fecha del contenido guardado', () => {
  const draft = createDraft({ storage: memoryStorage(), now: () => 5000 });
  assert.equal(draft.isNewer(4000, 3000), true);
  assert.equal(draft.isNewer(2000, 3000), false);
});

test('si storage lanza, se usa memoria y no se rompe', () => {
  const storage = {
    getItem() {
      throw new Error('bloqueado');
    },
    setItem() {
      throw new Error('bloqueado');
    },
    removeItem() {},
  };
  const draft = createDraft({ storage, now: () => 7 });
  draft.save({ i18n: {} }, 0);
  assert.deepEqual(draft.load(), { savedAt: 7, changes: { i18n: {} } });
});
