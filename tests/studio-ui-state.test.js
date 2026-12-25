import test from 'node:test';
import assert from 'node:assert/strict';
import { createUiState } from '../estudio-x7k2/ui-state.js';

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
    dump: () => Object.fromEntries(values),
  };
}

test('guarda y restaura panel, idioma, filtro y scroll', () => {
  const storage = memoryStorage();
  const ui = createUiState({ storage, panels: ['inicio', 'trabajo'] });
  ui.setPanel('trabajo');
  ui.setLang('trabajo', 'en');
  ui.setFilter('work', 'bodas');
  ui.setScroll('trabajo', 840);

  const again = createUiState({ storage, panels: ['inicio', 'trabajo'] });
  assert.equal(again.panel(), 'trabajo');
  assert.equal(again.lang('trabajo', 'es'), 'en');
  assert.equal(again.filter('work', 'todo'), 'bodas');
  assert.equal(again.scroll('trabajo'), 840);
});

test('cae a memoria si localStorage falla', () => {
  const storage = {
    getItem() {
      throw new Error('bloqueado');
    },
    setItem() {
      throw new Error('bloqueado');
    },
  };
  const ui = createUiState({ storage, panels: ['inicio'] });
  ui.setLang('inicio', 'pt');
  assert.equal(ui.lang('inicio', 'es'), 'pt');
  assert.equal(ui.panel(), 'inicio');
});

test('round-trip de workQuery y workView con estado antiguo', () => {
  const storage = memoryStorage({
    'dgv-studio-ui-v1': JSON.stringify({ panel: 'trabajo', filters: { work: 'bodas' } }),
  });
  const ui = createUiState({ storage, panels: ['trabajo'] });
  assert.equal(ui.get().filters.workQuery, '');
  assert.equal(ui.get().filters.workView, 'grid');
  ui.setFilter('workQuery', 'boda');
  ui.setFilter('workView', 'table');
  const again = createUiState({ storage, panels: ['trabajo'] });
  assert.equal(again.filter('workQuery', ''), 'boda');
  assert.equal(again.filter('workView', 'grid'), 'table');
});

test('ignora un panel que ya no existe', () => {
  const storage = memoryStorage({
    'dgv-studio-ui-v1': JSON.stringify({ panel: 'panel-viejo' }),
  });
  const ui = createUiState({ storage, panels: ['inicio', 'trabajo'] });
  assert.equal(ui.panel(), 'inicio');
});

test('no rompe si el acceso a localStorage lanza', () => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('localStorage bloqueado');
    },
  });
  try {
    const ui = createUiState({ panels: ['inicio'] });
    ui.setLang('inicio', 'en');
    assert.equal(ui.lang('inicio', 'es'), 'en');
    assert.equal(ui.panel(), 'inicio');
  } finally {
    delete globalThis.localStorage;
  }
});
