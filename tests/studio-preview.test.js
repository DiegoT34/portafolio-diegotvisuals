import test from 'node:test';
import assert from 'node:assert/strict';
import { createPreviewController, sectionForPanel } from '../estudio-x7k2/preview.js';

function fakeFrame({ readyState = 'complete', hasTarget = true } = {}) {
  const calls = [];
  const state = { readyState };
  const frame = {
    contentDocument: {
      get readyState() {
        return state.readyState;
      },
      getElementById(id) {
        if (!hasTarget) return null;
        return {
          scrollIntoView(options) {
            calls.push({ id, options });
          },
        };
      },
      querySelector(selector) {
        if (!hasTarget || !selector.includes('rolesText')) return null;
        return {
          style: {},
          setAttribute() {},
          getAttribute() { return ''; },
          scrollIntoView(options) {
            calls.push({ highlight: 'hero.rolesText', options });
          },
        };
      },
    },
    contentWindow: {
      location: {
        reload() {
          calls.push({ reload: true });
        },
      },
    },
  };
  return { frame, calls, state };
}

function fakeTextFrame({ readyState = 'complete' } = {}) {
  const calls = [];
  const state = { readyState };
  const makeNode = (key) => ({
    key,
    textContent: '',
    innerHTML: '',
    attrs: {},
    dataset: {},
    style: {},
    setAttribute(name, value) { this.attrs[name] = value; },
    getAttribute(name) { return this.attrs[name] ?? ''; },
    scrollIntoView(options) { calls.push({ scroll: key, options }); },
  });
  const nodes = new Map();
  const doc = {
    get readyState() { return state.readyState; },
    querySelectorAll(selector) {
      const match = [...nodes.values()].filter((node) => selector.includes(node.key));
      return match;
    },
    querySelector(selector) {
      const found = [...nodes.values()].find((node) => selector.includes(node.key));
      return found ?? null;
    },
  };
  nodes.set('hero.rolesText', makeNode('hero.rolesText'));
  const htmlNode = makeNode('work.titleHtml');
  htmlNode.dataset.i18nHtml = 'work.titleHtml';
  nodes.set('work.titleHtml', htmlNode);
  nodes.set('hero.portraitAlt', makeNode('hero.portraitAlt'));
  return { frame: { contentDocument: doc }, calls, state, nodes };
}

test('applyText actualiza nodos i18n, html y atributos', () => {
  const { frame, nodes } = fakeTextFrame();
  const controller = createPreviewController({ getFrame: () => frame });
  controller.applyText('hero.rolesText', 'Nuevo texto');
  controller.applyText('work.titleHtml', 'Nuevo <em>título</em>');
  controller.applyText('hero.portraitAlt', 'Nuevo alt');
  assert.equal(nodes.get('hero.rolesText').textContent, 'Nuevo texto');
  assert.equal(nodes.get('work.titleHtml').innerHTML, 'Nuevo <em>título</em>');
});

test('applyText resuelve rutas dinámicas de servicios y casos', () => {
  const { frame, nodes } = fakeTextFrame();
  nodes.set('services.items.portrait.title', {
    key: 'services.items.portrait.title',
    textContent: '',
    style: {},
    dataset: {},
    scrollIntoView() {},
  });
  const controller = createPreviewController({ getFrame: () => frame });
  controller.applyText('services.items.portrait.title', 'Retrato en vivo');
  assert.equal(nodes.get('services.items.portrait.title').textContent, 'Retrato en vivo');
});

test('applyText no falla si no existe el nodo', () => {
  const { frame } = fakeTextFrame();
  const controller = createPreviewController({ getFrame: () => frame });
  assert.doesNotThrow(() => controller.applyText('meta.title', 'x'));
});

test('sectionForPanel mapea los paneles del sitio', () => {
  assert.equal(sectionForPanel('trabajo'), 'trabajo');
  assert.equal(sectionForPanel('about'), 'sobre-mi');
  assert.equal(sectionForPanel('cv'), 'contacto');
  assert.equal(sectionForPanel('biblioteca'), null);
  assert.equal(sectionForPanel('ajustes'), null);
});

test('request hace scroll cuando el frame está listo', () => {
  const { frame, calls } = fakeFrame();
  const controller = createPreviewController({ getFrame: () => frame });
  controller.request('servicios');
  assert.deepEqual(calls, [
    { id: 'servicios', options: { behavior: 'smooth', block: 'start' } },
  ]);
});

test('request guarda la sección pendiente si el frame está cargando', () => {
  const { frame, calls, state } = fakeFrame({ readyState: 'loading' });
  const controller = createPreviewController({ getFrame: () => frame });
  controller.request('mejores');
  assert.deepEqual(calls, []);
  state.readyState = 'complete';
  controller.onLoad();
  assert.deepEqual(calls, [
    { id: 'mejores', options: { behavior: 'smooth', block: 'start' } },
  ]);
  controller.onLoad();
  assert.equal(calls.length, 1);
});

test('highlight resalta un campo y no falla si no existe', () => {
  const { frame, calls } = fakeFrame();
  const controller = createPreviewController({ getFrame: () => frame });
  controller.highlight('hero.rolesText');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].highlight, 'hero.rolesText');
  controller.highlight('no.existe');
  assert.equal(calls.length, 1);
});

test('reload recarga y aplica la sección al cargar', () => {
  const { frame, calls } = fakeFrame();
  const controller = createPreviewController({ getFrame: () => frame });
  controller.reload({ section: 'inicio' });
  assert.deepEqual(calls, [{ reload: true }]);
  controller.onLoad();
  assert.deepEqual(calls, [
    { reload: true },
    { id: 'inicio', options: { behavior: 'smooth', block: 'start' } },
  ]);
});
