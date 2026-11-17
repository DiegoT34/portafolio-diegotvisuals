# Estudio — Fase 2: edición y biblioteca — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) o `superpowers:executing-plans` para implementar este plan tarea a tarea. Los pasos usan checkbox (`- [ ]`).

**Goal:** Quitar fricción de la edición diaria: panel de traducciones accionable, buscador global, acciones en lote, reemplazo de fotos, duplicación, usos clicables y copia de tags desde ES.

**Architecture:** Se añaden módulos puros y testeables (`studio/translations-data.js`, `studio/focus.js`, `studio/command-palette.js`, `scripts/studio/translation-rules.mjs`) y helpers en `studio/state.js`/`studio/ops.js`. Los paneles existentes se conectan a esos módulos y a `ctx.actions`, que `studio.js` expone para que la paleta no simule clics. El store y el guardado actuales no cambian.

**Tech Stack:** Node.js 20.19+, módulos ES, Vite en middleware, `node:test`, HTML/CSS/JS sin framework.

**Spec:** `docs/superpowers/specs/2026-11-16-studio-flujo-edicion-publicacion-design.md` (sección 6 y criterios de aceptación de fase 2).

**Alcance:** solo **fase 2**. La fase 3 (historial de subidas y checklist) se planifica por separado al cerrar esta.

## Global Constraints

- El proyecto **no es un repositorio git**. No hay commits: cada tarea termina guardando archivos en disco y ejecutando las pruebas indicadas.
- No se ejecuta ningún deploy real de Netlify ni se consumen créditos.
- No se añaden dependencias nuevas.
- La suite base está en **93/93**. Cada tarea añade pruebas y la suite debe quedar en verde.
- La UI del estudio está en español.
- **Fuera de alcance:** traducción automática por IA, CMS externo, analíticas, modo claro, editor de recorte con punto focal manual y cambios en el diseño visual del sitio publicado.
- **No se modifica `js/` ni `css/` del sitio publicado**; solo el estudio y `content/` cuando el usuario guarde.
- Se mantiene el flujo ZIP + Netlify Drop y la subida automática opcional sin cambios.
- Reemplazo de fotos: slug nuevo, nunca sobrescribir el archivo con el mismo nombre. La foto anterior queda en la biblioteca sin usar.
- Los cambios en el estudio se guardan con el flujo normal; las fuentes de verdad siguen siendo los JSON de `content/`.
- `localStorage` del estudio usa la clave `dgv-studio-ui-v1` y debe seguir funcionando en memoria si falla.
- Las rutas nuevas respetan el guard de origen local existente (`127.0.0.1`, `localhost`, `::1`).
- Cada fase sube el `?v=` del enlace CSS de `studio/index.html`. Esta fase usa **`?v=20261117-1`**.
- Los tests no dependen de la red real ni del estado del proyecto: usan raíces temporales o datos en memoria.

## Review Focus

1. **Forma de los diccionarios ES/EN/PT al copiar o editar traducciones:** cualquier escritura por ruta debe conservar la forma; una clave nueva o un array más corto rompe la validación al guardar. Lo cubre Task 1 (`getAtPath`/`setAtPath`) y Task 2 (`translationRows` con cómputo de pendientes).
2. **Alts en la pestaña “Fotos”:** “pendiente” significa vacío o idéntico al ES **sin** la excepción de >12 caracteres ni claves fijas; los textos de sección sí la usan. Lo cubre Task 2 con un test de `translationRows` en modo `fotos`.
3. **Reemplazar una foto usada en galería, servicios, casos y alts:** deben moverse las cuatro referencias y la imagen vieja debe quedar sin usar, sin tocar archivos con el mismo nombre. Lo cubre Task 6 (`replacePhotoReferences` y `countPhotoUsages`).
4. **Duplicar servicio/caso con medios, rotación y tags:** ES/EN/PT deben conservar la misma forma y el mismo número de tags y descripciones de medios; el id nuevo debe ser único. Lo cubre Task 7.
5. **Foco pendiente al cambiar de panel o al deshacer:** un destino de otro panel no debe consumirse ni resaltarse, y el bus debe vaciarse tras consumirlo. Lo cubre Task 3 (`tests/studio-focus.test.js`) y la verificación manual de Task 8.

---

## Task 1: Utilidades compartidas de rutas y reglas de traducción

**Files:**
- Modify: `studio/state.js` (tras `composeTitle`, línea ~105)
- Create: `scripts/studio/translation-rules.mjs`
- Modify: `scripts/studio/validate.mjs` (constante `FIXED_IDENTICAL` línea 6 y condición líneas 305-312)
- Create: `tests/studio-translation-rules.test.js`
- Modify: `tests/studio-state.test.js`

**Interfaces:**
- Produces: `getAtPath(source, path)` — lee rutas con puntos e índices (`marquee.roles[0]`).
- Produces: `setAtPath(source, path, value)` — escribe creando nodos intermedios; devuelve `source`.
- Produces: `FIXED_IDENTICAL` (Set con las 15 claves de `validate.mjs`).
- Produces: `isPendingTranslation(es, translated, path) => boolean`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Añade a `tests/studio-state.test.js`:

```js
import { getAtPath, setAtPath } from '../studio/state.js';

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
```

Crea `tests/studio-translation-rules.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { isPendingTranslation } from '../scripts/studio/translation-rules.mjs';

test('isPendingTranslation respeta longitud, a11y y claves fijas', () => {
  assert.equal(isPendingTranslation('Hola', 'Hola', 'hero.label'), false);
  assert.equal(isPendingTranslation('Fotógrafo · Editor de video', 'Fotógrafo · Editor de video', 'hero.rolesText'), true);
  assert.equal(isPendingTranslation('Hola', '', 'hero.label'), true);
  assert.equal(isPendingTranslation('Pulsa aquí para abrir', 'Pulsa aquí para abrir', 'a11y.help'), false);
  assert.equal(isPendingTranslation('Abrir imagen', 'Abrir imagen', 'work.openImage'), false);
  assert.equal(isPendingTranslation('Bodas', 'Bodas', 'work.categories.bodas'), false);
});
```

- [ ] **Step 2: Verificar que fallan**

Run: `node --test tests/studio-state.test.js tests/studio-translation-rules.test.js`
Expected: FAIL con `getAtPath is not a function` y módulo no encontrado.

- [ ] **Step 3: Implementar `getAtPath`/`setAtPath`**

Añade en `studio/state.js` después de `composeTitle`:

```js
const pathKeys = (path) =>
  String(path)
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .filter(Boolean);

export function getAtPath(source, path) {
  return pathKeys(path).reduce(
    (node, key) => (node === null || node === undefined ? undefined : node[key]),
    source
  );
}

export function setAtPath(source, path, value) {
  const keys = pathKeys(path);
  const last = keys.pop();
  let node = source;
  for (const key of keys) {
    if (node[key] === null || typeof node[key] !== 'object') {
      node[key] = /^\d+$/.test(key) ? [] : {};
    }
    node = node[key];
  }
  node[last] = value;
  return source;
}
```

- [ ] **Step 4: Implementar las reglas compartidas**

Crea `scripts/studio/translation-rules.mjs` con el `Set` de 15 claves que hoy está en `validate.mjs` (`reels.open`, `reels.caption`, `best.imageAlt`, `best.caseLabel`, `hero.titleAria`, `hero.portraitAlt`, `about.imageAlt`, `contact.qrAlt`, `work.openImage`, `work.filterLabel`, `work.count.one`, `work.count.other`, `work.countPartial.one`, `work.countPartial.other`, `language.status`) y:

```js
export const FIXED_IDENTICAL = new Set([
  'reels.open', 'reels.caption', 'best.imageAlt', 'best.caseLabel',
  'hero.titleAria', 'hero.portraitAlt', 'about.imageAlt', 'contact.qrAlt',
  'work.openImage', 'work.filterLabel', 'work.count.one', 'work.count.other',
  'work.countPartial.one', 'work.countPartial.other', 'language.status',
]);

export function isPendingTranslation(es, translated, path) {
  if (typeof translated !== 'string' || !translated.trim()) return true;
  if (typeof es !== 'string') return false;
  return (
    translated === es &&
    es.trim().length > 12 &&
    !String(path).startsWith('a11y.') &&
    !FIXED_IDENTICAL.has(path)
  );
}
```

- [ ] **Step 5: Reutilizar la regla en el validador**

En `scripts/studio/validate.mjs`: importa `isPendingTranslation` desde `./translation-rules.mjs`, elimina el `Set` local `FIXED_IDENTICAL` y sustituye el bloque de aviso (líneas 305-312) por:

```js
      if (!translated.trim()) fail(`i18n.${lang}.${path}`, 'Texto vacío.');
      else if (isPendingTranslation(value, translated, path)) {
        warn(`i18n.${lang}.${path}`, 'Idéntico al español.');
      }
```

El comportamiento debe ser idéntico al actual: comprueba `npm test` y que `tests/content-validation.test.js` siga pasando.

- [ ] **Step 6: Verificar**

Run: `npm test`
Expected: PASS, con los nuevos tests incluidos. Sin cambios en los JSON de contenido.

## Task 2: Panel de traducciones

**Files:**
- Create: `studio/translations-data.js`
- Create: `studio/panels/translations.js`
- Modify: `studio/panels/index.js`
- Modify: `studio/preview.js` (mapa `SECTION_BY_PANEL`)
- Create: `tests/studio-translations.test.js`

**Interfaces:**
- Consumes: `getAtPath` de Task 1 e `isPendingTranslation` de Task 1.
- Produces: `translationRows(i18n, { lang, mode, section, query, onlyPending })` → array de `{ path, es, value, section, pending }`.
- Produces: panel con clave `traducciones`, label `Traducciones`, `keys: ['i18n']`.

- [ ] **Step 1: Escribir las pruebas de selección de filas**

Crea `tests/studio-translations.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { translationRows } from '../studio/translations-data.js';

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
```

- [ ] **Step 2: Verificar que falla**

Run: `node --test tests/studio-translations.test.js`
Expected: FAIL con módulo no encontrado.

- [ ] **Step 3: Implementar el módulo de datos**

Crea `studio/translations-data.js`:

```js
import { getAtPath } from './state.js';
import { isPendingTranslation } from '../scripts/studio/translation-rules.mjs';

const normalize = (value) =>
  String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function translationRows(
  i18n,
  { lang = 'en', mode = 'textos', section = 'todo', query = '', onlyPending = true } = {}
) {
  const entries = [];
  if (mode === 'fotos') {
    Object.entries(i18n.es?.worksAlts ?? {}).forEach(([slug, es]) => {
      entries.push({ path: `worksAlts.${slug}`, es, section: 'fotos' });
    });
  } else {
    const walk = (node, prefix) => {
      Object.entries(node ?? {}).forEach(([key, value]) => {
        if (key === 'a11y' || key === 'worksAlts') return;
        const path = prefix ? `${prefix}.${key}` : key;
        if (typeof value === 'string') {
          entries.push({ path, es: value, section: (prefix || key).split('.')[0] });
        } else if (value && typeof value === 'object') {
          walk(value, path);
        }
      });
    };
    walk(i18n.es, '');
  }

  const needle = normalize(query.trim());
  return entries
    .map((row) => {
      const value = getAtPath(i18n[lang], row.path);
      const text = typeof value === 'string' ? value : '';
      const pending =
        mode === 'fotos'
          ? !text.trim() || text === row.es
          : isPendingTranslation(row.es, text, row.path);
      return { ...row, value: text, pending };
    })
    .filter(
      (row) =>
        (section === 'todo' || row.section === section) &&
        (!onlyPending || row.pending) &&
        (!needle || normalize(row.path).includes(needle) || normalize(row.es).includes(needle))
    );
}
```

- [ ] **Step 4: Implementar el panel**

Crea `studio/panels/translations.js` con `export default { label: 'Traducciones', keys: ['i18n'], mount(root, ctx) { ... } }`:

- Estado local: `let lang = ctx.ui.lang('traducciones', 'en')` (si no es `en`/`pt`, usar `en`); `let mode = 'textos'`; `let section = 'todo'`; `let query = ''`; `let onlyPending = true`.
- HTML: `<h2>Traducciones</h2>`, `<div id="lang"></div>`, `<div class="toolbar">` con `<select id="mode">` (Textos/Fotos), `<select id="section">`, `<input id="search" type="text">`, `<label class="filter"><input type="checkbox" id="pending" checked /> Solo pendientes</label>`, `<button id="copy-all">Copiar todo de ES</button>`, y `<div id="rows"></div>`.
- `draw()`:
  1. `langBox.replaceChildren(languageTabs(lang, (next) => { lang = next; ctx.ui.setLang('traducciones', next); draw(); }))`.
  2. `const rows = translationRows(ctx.store.get().i18n, { lang, mode, section, query, onlyPending })`; actualiza las opciones de `#section` con `['todo', ...new Set(translationRows(i18n, {lang, mode, onlyPending:false}).map(r=>r.section))]`.
  3. Agrupa `rows` por `row.section`. Para cada sección crea un `<h3>` con `${seccion} — ${translated}/${total}` y un botón **Copiar todo de ES** que hace un solo `ctx.store.update('i18n', (i18n) => rowsDeSeccion.forEach((row) => setAtPath(i18n[lang], row.path, row.es)))` y luego `draw()`.
  4. Cada fila usa `textField({ label: row.path, value: row.value, multiline: row.es.length > 80, reference: row.es, onCopy: () => row.es, onChange: (value) => ctx.store.update('i18n', (i18n) => setAtPath(i18n[lang], row.path, value)) })`. No llames a `draw()` en `onChange` para no perder el foco mientras se escribe.
- Los `input`/`select`/checkbox actualizan su variable y llaman a `draw()`.

- [ ] **Step 5: Registrar el panel**

En `studio/panels/index.js`: importa `translations` desde `./panels/translations.js` y añade `traducciones,` después de `contacto`. En `studio/preview.js`, añade `traducciones: null` al mapa `SECTION_BY_PANEL` junto a `biblioteca`/`ajustes`.

- [ ] **Step 6: Verificar**

Run: `npm test`
Expected: PASS. Después, en el navegador: abrir **Traducciones**, ver pendientes en EN, cambiar a PT, filtrar por `hero`, buscar `presentacion`, copiar un campo y “Copiar todo” de una sección; comprobar que el indicador de cambios se enciende y que Ctrl+Z restaura. No guardar.

## Task 3: Bus de foco y resaltado

**Files:**
- Create: `studio/focus.js`
- Create: `tests/studio-focus.test.js`
- Modify: `studio/studio.css` (añadir `.is-focused`)
- Modify: `studio/panels/work.js`, `studio/panels/services.js`, `studio/panels/best.js`

**Interfaces:**
- Produces: `requestFocus(panel, target)`, `consumeFocus(panel)`, `clearFocus()`, `highlight(element)`.
- Consumes: `data-slug` en las tarjetas de Trabajo; hay que añadir `details.dataset.id = service.id` / `item.id` en Servicios y Mejores.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crea `tests/studio-focus.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { requestFocus, consumeFocus, clearFocus } from '../studio/focus.js';

test('consumeFocus solo entrega el destino al panel correcto y lo vacía', () => {
  clearFocus();
  requestFocus('servicios', { type: 'service', id: 'portrait' });
  assert.equal(consumeFocus('trabajo'), null);
  assert.deepEqual(consumeFocus('servicios'), { type: 'service', id: 'portrait' });
  assert.equal(consumeFocus('servicios'), null);
});
```

- [ ] **Step 2: Verificar que falla**

Run: `node --test tests/studio-focus.test.js`
Expected: FAIL con módulo no encontrado.

- [ ] **Step 3: Implementar el bus**

Crea `studio/focus.js`:

```js
let pending = null;

export function requestFocus(panel, target) {
  pending = { panel, target };
}

export function consumeFocus(panel) {
  if (!pending || pending.panel !== panel) return null;
  const target = pending.target;
  pending = null;
  return target;
}

export function clearFocus() {
  pending = null;
}

export function highlight(element) {
  if (!element) return;
  element.classList.add('is-focused');
  element.scrollIntoView({ block: 'center', behavior: 'smooth' });
  setTimeout(() => element.classList.remove('is-focused'), 2500);
}
```

- [ ] **Step 4: Añadir el estilo**

En `studio/studio.css`, después del bloque `button:focus-visible, ...`:

```css
.is-focused {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  box-shadow: 0 0 0 4px rgba(199, 215, 217, 0.14);
}
```

- [ ] **Step 5: Consumir el foco en los paneles**

En `work.js`, al final de `render()` (justo después de `renderBulkCategories()`):

```js
      const target = consumeFocus('trabajo');
      if (target?.type === 'photo') {
        filter = 'todo';
        ctx.ui.setFilter('work', filter);
        renderFilters();
        const card = [...grid.querySelectorAll('.card')].find(
          (element) => element.dataset.slug === target.id
        );
        highlight(card);
      }
```

En `services.js` y `best.js`: añade `details.dataset.id = service.id` (o `item.id`) donde se crea el `<details>`; al final de `render()`:

```js
      const target = consumeFocus('servicios'); // 'mejores' en best.js
      if (target?.type === 'service' || target?.type === 'case') {
        const editor = [...list.querySelectorAll('.service-editor')].find(
          (element) => element.dataset.id === target.id
        );
        if (editor) {
          editor.open = true;
          highlight(editor);
        }
      }
```

Importa `consumeFocus`/`highlight` desde `../focus.js` en los tres paneles.

- [ ] **Step 6: Verificar**

Run: `npm test`
Expected: PASS. En el navegador, desde la consola: `import('/studio/focus.js').then(m => { m.requestFocus('trabajo', {type:'photo', id:'mg-0004'}); document.querySelector('#nav [data-panel="trabajo"]').click(); })`; la tarjeta debe resaltarse ~2,5 s. Repetir con `servicios` y `mejores`.

## Task 4: Paleta de comandos `Ctrl + K`

**Files:**
- Create: `studio/command-palette.js`
- Create: `tests/studio-command-palette.test.js`
- Modify: `studio/studio.js` (extraer acciones con nombre, `ctx.actions`, atajo Ctrl+K)
- Modify: `studio/studio.css` (estilos de la paleta)

**Interfaces:**
- Consumes: `ctx.actions` de `studio.js` y `requestFocus` de Task 3.
- Produces: `buildCommands(content, actions)` y `searchCommands(commands, query)`.
- Produces: `openCommandPalette(ctx)` — crea y muestra el `<dialog>`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crea `tests/studio-command-palette.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCommands, searchCommands } from '../studio/command-palette.js';

const content = {
  works: { items: [{ slug: 'bodas-01', cat: 'bodas' }] },
  services: [{ id: 'portrait' }],
  bestWorks: [{ id: 'concert' }],
  i18n: {
    es: {
      worksAlts: { 'bodas-01': 'Sesión de bodas' },
      services: { items: { portrait: { title: 'Retrato' } } },
      best: { items: { concert: { title: 'Concierto' } } },
    },
  },
};
const actions = {
  panels: { trabajo: 'Trabajo', servicios: 'Servicios', mejores: 'Mejores' },
  openPanel() {}, focus() {}, save() {}, check() {}, build() {}, deploy() {}, openPage() {}, togglePreview() {}, settings() {},
};

test('buildCommands incluye secciones, fotos, servicios, casos y acciones', () => {
  const commands = buildCommands(content, actions);
  assert.ok(commands.some((item) => item.id === 'panel:trabajo'));
  assert.ok(commands.some((item) => item.id === 'photo:bodas-01' && item.label.includes('Sesión de bodas')));
  assert.ok(commands.some((item) => item.id === 'service:portrait'));
  assert.ok(commands.some((item) => item.id === 'case:concert'));
  assert.ok(commands.some((item) => item.id === 'action:guardar'));
});

test('searchCommands ignora acentos y prioriza coincidencias al inicio', () => {
  const commands = buildCommands(content, actions);
  const found = searchCommands(commands, 'retrato');
  assert.equal(found[0].id, 'service:portrait');
  assert.ok(found.some((item) => item.id === 'photo:bodas-01') === false);
});
```

- [ ] **Step 2: Verificar que falla**

Run: `node --test tests/studio-command-palette.test.js`
Expected: FAIL con módulo no encontrado.

- [ ] **Step 3: Implementar búsqueda y comandos**

En `studio/command-palette.js`, sin acceder al DOM en `buildCommands`/`searchCommands`:

```js
const normalize = (value) =>
  String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function buildCommands(content, actions) {
  const commands = [];
  Object.entries(actions.panels ?? {}).forEach(([id, label]) => {
    commands.push({ id: `panel:${id}`, label, group: 'Secciones', run: () => actions.openPanel(id) });
  });
  content.works.items.forEach((item) => {
    const alt = content.i18n.es.worksAlts?.[item.slug] ?? '';
    commands.push({
      id: `photo:${item.slug}`,
      label: `${item.slug} · ${alt}`,
      group: 'Fotos',
      run: () => actions.focus('trabajo', { type: 'photo', id: item.slug }),
    });
  });
  content.services.forEach((service) => {
    commands.push({
      id: `service:${service.id}`,
      label: content.i18n.es.services.items[service.id]?.title ?? service.id,
      group: 'Servicios',
      run: () => actions.focus('servicios', { type: 'service', id: service.id }),
    });
  });
  content.bestWorks.forEach((item) => {
    commands.push({
      id: `case:${item.id}`,
      label: content.i18n.es.best.items[item.id]?.title ?? item.id,
      group: 'Casos',
      run: () => actions.focus('mejores', { type: 'case', id: item.id }),
    });
  });
  [
    ['guardar', 'Guardar', actions.save],
    ['revisar', 'Revisar', actions.check],
    ['zip', 'Generar ZIP', actions.build],
    ['subir', 'Subir', actions.deploy],
    ['pagina', 'Abrir página', actions.openPage],
    ['vista', 'Ocultar/Mostrar vista', actions.togglePreview],
    ['ajustes', 'Ir a Ajustes', actions.settings],
  ].forEach(([id, label, run]) => {
    commands.push({ id: `action:${id}`, label, group: 'Acciones', run });
  });
  return commands;
}

export function searchCommands(commands, query) {
  const needle = normalize(query.trim());
  if (!needle) return commands;
  const matches = commands.filter((item) => normalize(`${item.label} ${item.group}`).includes(needle));
  return matches.sort((a, b) => {
    const aStarts = normalize(a.label).startsWith(needle) ? 0 : 1;
    const bStarts = normalize(b.label).startsWith(needle) ? 0 : 1;
    return aStarts - bStarts || a.label.localeCompare(b.label);
  });
}
```

Añade `openCommandPalette(ctx)` que crea un `<dialog class="palette-dialog">` con `<form method="dialog">`, un `<input id="palette-search">` y una `<div id="palette-list">`; al escribir, rellena la lista con botones de `searchCommands(buildCommands(ctx.store.get(), ctx.actions), input.value)`; flechas mueven `aria-selected`/clase `.is-active`, Enter ejecuta `run()` y cierra, Escape cierra. Usa el mismo patrón de diálogo que `showPublishState` en `studio.js`.

- [ ] **Step 4: Exponer `ctx.actions` y el atajo**

En `studio.js`, convierte los manejadores anónimos de `#check`, `#build` y `#deploy` en funciones `runCheck()`, `runBuild()`, `runDeploy()` y enlázalas con `addEventListener('click', runCheck)` etc., sin cambiar su lógica. Añade al objeto `ctx`:

```js
  actions: {
    panels: Object.fromEntries(Object.entries(panels).map(([id, panel]) => [id, panel.label])),
    save: () => save(),
    check: runCheck,
    build: runBuild,
    deploy: runDeploy,
    openPage: () => document.querySelector('#open-page').click(),
    togglePreview: () => setPreviewVisible(preview.hidden, { reload: true }),
    settings: () => openPanel('ajustes'),
    focus: (panel, target) => {
      requestFocus(panel, target);
      openPanel(panel);
    },
  },
```

Importa `requestFocus` desde `./focus.js` y `openCommandPalette` desde `./command-palette.js`. En el listener global de teclado, antes del bloque `Ctrl+S`:

```js
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    openCommandPalette(ctx);
    return;
  }
```

- [ ] **Step 5: Estilos**

En `studio/studio.css`, junto al bloque `dialog`:

```css
.palette-dialog {
  min-width: 520px;
  max-width: 720px;
}
.palette-dialog input {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--panel-2);
  color: var(--text);
}
.palette-list {
  max-height: 50vh;
  overflow: auto;
  margin-top: 12px;
  display: grid;
  gap: 4px;
}
.palette-list button {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  text-align: left;
}
.palette-list button.is-active {
  border-color: var(--accent);
  background: #222d30;
}
.palette-list small {
  color: var(--muted);
  white-space: nowrap;
}
```

- [ ] **Step 6: Verificar**

Run: `npm test`. En el navegador: Ctrl+K abre, escribe `retrato`, flechas + Enter abre Servicios y resalta el editor; Escape cierra; escribe `guardar` y Enter ejecuta Guardar (sin cambios pendientes, no debe pasar nada). No publicar.

## Task 5: Acciones en lote en Trabajo

**Files:**
- Modify: `studio/ops.js` (junto a `setGalleryCategory`)
- Create: `tests/studio-ops-extra.test.js`
- Modify: `studio/panels/work.js`
- Modify: `studio/studio.css` (wrap de `.toolbar` si hace falta)

**Interfaces:**
- Produces: `setBulkAlts(content, slugs, base, copyToOther = false)`.
- Produces: `removeGalleryItems(content, slugs)`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crea `tests/studio-ops-extra.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { setBulkAlts, removeGalleryItems } from '../studio/ops.js';

const content = () => ({
  works: { items: [{ slug: 'a', cat: 'bodas' }, { slug: 'b', cat: 'bodas' }, { slug: 'c', cat: 'retrato' }] },
  i18n: {
    es: { worksAlts: { a: 'A', b: 'B', c: 'C' } },
    en: { worksAlts: { a: 'A', b: 'B', c: 'C' } },
    pt: { worksAlts: { a: 'A', b: 'B', c: 'C' } },
  },
});

test('setBulkAlts numera en orden de galería y copia a EN/PT solo si se pide', () => {
  const data = content();
  setBulkAlts(data, ['b', 'a'], 'Sesión de bodas');
  assert.equal(data.i18n.es.worksAlts.a, 'Sesión de bodas 1');
  assert.equal(data.i18n.es.worksAlts.b, 'Sesión de bodas 2');
  assert.equal(data.i18n.en.worksAlts.a, 'A');

  setBulkAlts(data, ['a'], 'Sesión', true);
  assert.equal(data.i18n.en.worksAlts.a, 'Sesión 1');
  assert.equal(data.i18n.pt.worksAlts.a, 'Sesión 1');
});

test('removeGalleryItems quita fotos y alts de los tres idiomas', () => {
  const data = content();
  removeGalleryItems(data, ['a', 'c']);
  assert.deepEqual(data.works.items.map((item) => item.slug), ['b']);
  assert.equal(data.i18n.es.worksAlts.a, undefined);
  assert.equal(data.i18n.pt.worksAlts.c, undefined);
});
```

- [ ] **Step 2: Verificar que falla**

Run: `node --test tests/studio-ops-extra.test.js`
Expected: FAIL con funciones no exportadas.

- [ ] **Step 3: Implementar en `ops.js`**

```js
export function setBulkAlts(content, slugs, base, copyToOther = false) {
  const selected = new Set(slugs);
  let count = 0;
  content.works.items.forEach((item) => {
    if (!selected.has(item.slug)) return;
    count += 1;
    const alt = `${String(base).trim()} ${count}`;
    const langs = copyToOther ? ['es', 'en', 'pt'] : ['es'];
    langs.forEach((lang) => {
      if (!content.i18n[lang].worksAlts) content.i18n[lang].worksAlts = {};
      content.i18n[lang].worksAlts[item.slug] = alt;
    });
  });
  return content;
}

export function removeGalleryItems(content, slugs) {
  const selected = new Set(slugs);
  content.works.items = content.works.items.filter((item) => !selected.has(item.slug));
  ['es', 'en', 'pt'].forEach((lang) => {
    selected.forEach((slug) => delete content.i18n[lang].worksAlts?.[slug]);
  });
  return content;
}
```

- [ ] **Step 4: UI en Trabajo**

En `work.js`, importa ambas funciones. Añade a la `.toolbar` principal: `<button id="select-all">Seleccionar todo</button>`, `<button id="clear-selection">Limpiar</button>`, `<button id="bulk-alt">Alt en lote</button>`, `<button id="remove-selected">Quitar seleccionadas</button>`. Tras `render()`, actualiza `#selection` con `${selected.size} seleccionadas`.

- `select-all`: añade los slugs visibles del filtro, marca `.is-selected`, actualiza `#selection`.
- `clear-selection`: vacía el set y quita `.is-selected`.
- `bulk-alt`: si `selected.size === 0`, toast y salir. Crea un `<dialog>` con `<form method="dialog">`: input `base`, `<div id="preview">` que muestra los tres primeros alts (`${base} 1`…), checkbox `copy` (sin marcar) y botones **Aplicar**/**Cancelar**. Al aplicar, si `!base.trim()`, toast y cancelar; si no, un solo `ctx.store.updateMany(['i18n'], (next) => setBulkAlts(next, [...selected], base, copy.checked))`, `render()`, toast `Alts actualizados.` con **Deshacer** → `ctx.undoLast()`.
- `remove-selected`: `ctx.store.updateMany(['works','i18n'], (next) => removeGalleryItems(next, [...selected]))`, vacía `selected`, `render()`, toast con **Deshacer**.

Si la barra se desborda a 1024 px, añade `flex-wrap: wrap;` a `.toolbar` en `studio.css`.

- [ ] **Step 5: Verificar**

Run: `npm test`. En el navegador: Trabajo → Seleccionar todo → Alt en lote con base `Sesión de bodas` → comprobar los tres primeros alts; Deshacer. Luego seleccionar 2 fotos → Quitar seleccionadas → Deshacer → estado **Limpio**. Sin guardar.

## Task 6: Reemplazar una foto conservando sus usos

**Files:**
- Modify: `studio/ops.js`
- Modify: `tests/studio-ops-extra.test.js`
- Modify: `studio/panels/library.js`

**Interfaces:**
- Produces: `countPhotoUsages(content, slug) => { gallery, services, cases }`.
- Produces: `replacePhotoReferences(content, from, to)`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Añade a `tests/studio-ops-extra.test.js`:

```js
import { countPhotoUsages, replacePhotoReferences } from '../studio/ops.js';

test('countPhotoUsages cuenta y nombra galería, servicios y casos', () => {
  const data = content();
  data.services = [{ id: 'portrait', media: [{ type: 'image', slug: 'a' }] }];
  data.bestWorks = [{ id: 'concert', slug: 'a', year: '2024' }];
  assert.deepEqual(countPhotoUsages(data, 'a'), { gallery: 1, services: ['portrait'], cases: ['concert'] });
});

test('replacePhotoReferences mueve todos los usos y el alt en los tres idiomas', () => {
  const data = content();
  data.services = [{ id: 'portrait', media: [{ type: 'image', slug: 'a' }, { type: 'image', slug: 'c' }] }];
  data.bestWorks = [{ id: 'concert', slug: 'a', year: '2024' }];
  replacePhotoReferences(data, 'a', 'nuevo-slug');
  assert.ok(data.works.items.some((item) => item.slug === 'nuevo-slug'));
  assert.equal(data.services[0].media[0].slug, 'nuevo-slug');
  assert.equal(data.services[0].media[1].slug, 'c');
  assert.equal(data.bestWorks[0].slug, 'nuevo-slug');
  assert.equal(data.i18n.es.worksAlts['nuevo-slug'], 'A');
  assert.equal(data.i18n.es.worksAlts.a, undefined);
  assert.equal(data.i18n.pt.worksAlts['nuevo-slug'], 'A');
});
```

- [ ] **Step 2: Verificar que falla**

Run: `node --test tests/studio-ops-extra.test.js`
Expected: FAIL.

- [ ] **Step 3: Implementar**

```js
export function countPhotoUsages(content, slug) {
  return {
    gallery: (content.works.items ?? []).filter((item) => item.slug === slug).length,
    services: (content.services ?? [])
      .filter((service) => service.media?.some((media) => media.slug === slug))
      .map((service) => service.id),
    cases: (content.bestWorks ?? [])
      .filter((item) => item.slug === slug)
      .map((item) => item.id),
  };
}

export function replacePhotoReferences(content, from, to) {
  const replace = (slug) => (slug === from ? to : slug);
  (content.works.items ?? []).forEach((item) => {
    item.slug = replace(item.slug);
  });
  (content.services ?? []).forEach((service) => {
    (service.media ?? []).forEach((media) => {
      if (media.type === 'image') media.slug = replace(media.slug);
    });
  });
  (content.bestWorks ?? []).forEach((item) => {
    item.slug = replace(item.slug);
  });
  ['es', 'en', 'pt'].forEach((lang) => {
    const alts = content.i18n[lang].worksAlts ?? {};
    if (Object.hasOwn(alts, from)) {
      alts[to] = alts[from];
      delete alts[from];
    }
  });
  return content;
}
```

- [ ] **Step 4: UI en Biblioteca**

En `library.js`, importa `countPhotoUsages`/`replacePhotoReferences`. Añade en cada tarjeta `<button type="button" data-replace="${image.slug}">Reemplazar foto</button>` y un `<input type="file" accept="image/jpeg,image/png,image/webp" hidden id="replace-file">` en el contenedor. Al pulsar `data-replace`: guarda el slug viejo, dispara el input de archivo; al cambiar, `const { entry } = await ctx.api.uploadImage(file)`, `ctx.registerImage(entry)`, calcula `const usages = countPhotoUsages(ctx.store.get(), oldSlug)` y pide confirmación con el texto exacto:

```
Se reemplazará en ${usages.services.length} servicios y ${usages.cases.length} casos. La foto anterior quedará en la biblioteca como sin usar.
```

Si confirma: `ctx.store.updateMany(['works','services','bestWorks','i18n'], (next) => replacePhotoReferences(next, oldSlug, entry.slug))`, `await renderLibrary()`, toast `Foto reemplazada. Guarda los cambios.` con **Deshacer**. Limpia `input.value = ''` siempre. La imagen vieja no se elimina: el botón “Eliminar” sigue disponible.

- [ ] **Step 5: Verificar**

Run: `npm test`. En el navegador: elegir una foto usada, reemplazar con un archivo de prueba, confirmar, comprobar que galería/servicios/casos y alts apuntan al slug nuevo y que la vieja aparece como “sin usar”. Deshacer hasta **Limpio** y no guardar: el archivo nuevo queda en el servidor, pero eso ya pasa hoy con “Añadir imágenes”.

## Task 7: Duplicar servicio o caso

**Files:**
- Modify: `studio/ops.js`
- Modify: `tests/studio-ops-extra.test.js`
- Modify: `studio/panels/services.js`
- Modify: `studio/panels/best.js`

**Interfaces:**
- Produces: `duplicateService(content, id, newId)` y `duplicateCase(content, id, newId)`.
- Consumes: `uniqueSlugClient` de `ops.js`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Añade a `tests/studio-ops-extra.test.js`:

```js
import { duplicateService, duplicateCase } from '../studio/ops.js';

const contentWithItems = () => {
  const data = content();
  data.services = [{ id: 'portrait', media: [{ type: 'image', slug: 'a' }], rotate: { range: [3000, 5000] } }];
  data.bestWorks = [{ id: 'concert', slug: 'a', year: '2024' }];
  ['es', 'en', 'pt'].forEach((lang) => {
    data.i18n[lang].services = { items: { portrait: { title: 'Retrato', tags: ['A', 'B'], media: ['Uno'] } } };
    data.i18n[lang].best = { items: { concert: { title: 'Concierto', tags: ['Luz'], category: 'Evento', client: 'X', description: 'Y' } } };
  });
  return data;
};

test('duplicateService clona estructura, textos y medios justo después del original', () => {
  const data = contentWithItems();
  duplicateService(data, 'portrait', 'portrait-copia');
  assert.deepEqual(data.services.map((item) => item.id), ['portrait', 'portrait-copia']);
  assert.equal(data.services[0].media[0].slug, data.services[1].media[0].slug);
  assert.notEqual(data.services[0].media, data.services[1].media);
  assert.equal(data.i18n.es.services.items['portrait-copia'].title, 'Retrato (copia)');
  assert.equal(data.i18n.en.services.items['portrait-copia'].title, 'Retrato');
  assert.equal(data.i18n.es.services.items['portrait-copia'].media.length, 1);
});

test('duplicateCase clona el caso con id único y no comparte arrays', () => {
  const data = contentWithItems();
  duplicateCase(data, 'concert', 'concert-copia');
  assert.deepEqual(data.bestWorks.map((item) => item.id), ['concert', 'concert-copia']);
  assert.equal(data.i18n.es.best.items['concert-copia'].title, 'Concierto (copia)');
  assert.notEqual(data.i18n.es.best.items.concert.tags, data.i18n.es.best.items['concert-copia'].tags);
});
```

- [ ] **Step 2: Verificar que falla**

Run: `node --test tests/studio-ops-extra.test.js`
Expected: FAIL.

- [ ] **Step 3: Implementar**

```js
export function duplicateService(content, id, newId) {
  const index = content.services.findIndex((service) => service.id === id);
  if (index < 0) throw new Error(`El servicio ${id} no existe.`);
  const source = content.services[index];
  content.services.splice(index + 1, 0, {
    ...source,
    id: newId,
    media: source.media.map((media) => ({ ...media })),
    rotate: source.rotate ? structuredClone(source.rotate) : null,
  });
  ['es', 'en', 'pt'].forEach((lang) => {
    const original = content.i18n[lang].services.items[id] ?? {};
    content.i18n[lang].services.items[newId] = {
      ...original,
      title: lang === 'es' ? `${original.title ?? ''} (copia)` : original.title,
      tags: [...(original.tags ?? [])],
      media: [...(original.media ?? [])],
    };
  });
  return content;
}

export function duplicateCase(content, id, newId) {
  const index = content.bestWorks.findIndex((item) => item.id === id);
  if (index < 0) throw new Error(`El caso ${id} no existe.`);
  const source = content.bestWorks[index];
  content.bestWorks.splice(index + 1, 0, { ...source, id: newId });
  ['es', 'en', 'pt'].forEach((lang) => {
    const original = content.i18n[lang].best.items[id] ?? {};
    content.i18n[lang].best.items[newId] = {
      ...original,
      title: lang === 'es' ? `${original.title ?? ''} (copia)` : original.title,
      tags: [...(original.tags ?? [])],
    };
  });
  return content;
}
```

- [ ] **Step 4: Botones en los paneles**

En `services.js`, importa `duplicateService`; en el `.service-body` añade `<button type="button" class="duplicate">Duplicar</button>` y su listener:

```js
const newId = uniqueSlugClient(
  `${service.id}-copia`,
  new Set(state().services.map((item) => item.id))
);
ctx.store.updateMany(['services', 'i18n'], (next) => duplicateService(next, service.id, newId));
render();
ctx.toast(`Servicio ${newId} creado.`, { actionLabel: 'Deshacer', timeout: 5000, onAction: () => ctx.undoLast() });
```

En `best.js`, igual con `duplicateCase`, `bestWorks` y el texto `Caso ${newId} creado.`.

- [ ] **Step 5: Verificar**

Run: `npm test`. En el navegador: duplicar un servicio y un caso, comprobar que aparecen justo después, que el título ES termina en `(copia)` y que ED/PT conservan el texto; Deshacer dos veces hasta **Limpio**. Sin guardar.

## Task 8: Usos clicables en Biblioteca

**Files:**
- Modify: `studio/panels/library.js`
- Modify: `studio/studio.css` (estilo `.usage`)

**Interfaces:**
- Consumes: `requestFocus` de Task 3 y `ctx.openPanel`.

- [ ] **Step 1: Cambiar `usagesOf` por lista de destinos**

En `library.js`, sustituye `usagesOf` por `usageEntriesOf(image)`:

```js
      const usageEntriesOf = (image) => {
        const entries = [];
        if (state.works.items.some((item) => item.slug === image.slug)) {
          entries.push({ label: 'Galería', panel: 'trabajo', target: { type: 'photo', id: image.slug } });
        }
        state.services.forEach((service) => {
          if (service.media?.some((media) => media.slug === image.slug)) {
            entries.push({
              label: `Servicio · ${state.i18n.es.services.items[service.id]?.title ?? service.id}`,
              panel: 'servicios',
              target: { type: 'service', id: service.id },
            });
          }
        });
        state.bestWorks.forEach((item) => {
          if (item.slug === image.slug) {
            entries.push({
              label: `Caso · ${state.i18n.es.best.items[item.id]?.title ?? item.id}`,
              panel: 'mejores',
              target: { type: 'case', id: item.id },
            });
          }
        });
        return entries;
      };
```

Actualiza el filtro “Solo sin usar” y el texto de la tarjeta para usar `usageEntriesOf(image)`.

- [ ] **Step 2: Renderizar botones y enlazar**

Sustituye el `<span>` de usos por:

```js
          <div class="usage-list">${usageEntriesOf(image)
            .map(
              (entry) =>
                `<button type="button" class="usage" data-usage-panel="${entry.panel}" data-usage-type="${entry.target.type}" data-usage-id="${entry.target.id}">${entry.label}</button>`
            )
            .join('') || '<span class="hint">sin usar</span>'}</div>
```

Tras `grid.innerHTML = ...`:

```js
      grid.querySelectorAll('[data-usage-panel]').forEach((button) => {
        button.addEventListener('click', () => {
          const { usagePanel, usageType, usageId } = button.dataset;
          requestFocus(usagePanel, { type: usageType, id: usageId });
          ctx.openPanel(usagePanel);
        });
      });
```

Importa `requestFocus` desde `../focus.js`.

- [ ] **Step 3: Estilo**

En `studio/studio.css`:

```css
.usage-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin: 6px 0;
}
.usage {
  padding: 3px 7px;
  font-size: 11px;
}
```

- [ ] **Step 4: Verificar**

Run: `npm test`. En el navegador: Biblioteca → pulsar un uso “Servicio · …” debe abrir Servicios, abrir el `<details>` y resaltarlo ~2,5 s; igual para Galería y Caso. Sin guardar.

## Task 9: Copiar tags de ES

**Files:**
- Modify: `studio/fields.js` (`chipsField`, líneas 95-155)
- Modify: `studio/panels/home.js`, `studio/panels/services.js`, `studio/panels/best.js`

**Interfaces:**
- Consumes: `referenceBlock` y `copyButton` privados de `fields.js`.
- Produces: `chipsField({ label, values, onChange, reference = null, onCopy = null })`.

- [ ] **Step 1: Extender `chipsField`**

Cambia la firma a `export function chipsField({ label, values, onChange, reference = null, onCopy = null })`. Dentro de `render`, antes de `wrapper.append(title, list)`, añade:

```js
  if (reference) wrapper.append(referenceBlock(reference.join(', ')));
  if (onCopy) {
    wrapper.append(
      copyButton(onCopy, (next) => {
        current = Array.isArray(next) ? [...next] : [];
        onChange([...current]);
        render();
      })
    );
  }
```

El orden debe ser `title`, `list`, `reference`, `copy`. No cambies el comportamiento de ↑/↓/×/+ Añadir.

- [ ] **Step 2: Usarlo en los tres puntos**

- `home.js:93-99`: define `const esRoles = state().i18n.es.marquee.roles ?? [];` y pasa `reference: lang === 'es' ? null : esRoles, onCopy: lang === 'es' ? null : () => esRoles`.
- `services.js:83-90`: pasa `reference: lang === 'es' ? null : esItem.tags ?? [], onCopy: lang === 'es' ? null : () => esItem.tags ?? []`.
- `best.js:112-119`: pasa `reference: lang === 'es' ? null : esCopy.tags ?? [], onCopy: lang === 'es' ? null : () => esCopy.tags ?? []`.

- [ ] **Step 3: Verificar**

Run: `npm test`. En el navegador, con idioma EN: los tres bloques muestran los tags ES y **Copiar de ES**; al pulsarlo, los chips se sustituyen y el botón dice “Copiado” 1,4 s; Ctrl+Z restaura. En ES no aparece el botón. Sin guardar.

## Task 10: Cierre de fase — versión CSS, documentación y verificación

**Files:**
- Modify: `studio/index.html` (`?v=20261117-1`)
- Modify: `README.md`
- Modify: `docs/studio.md`
- Modify: `docs/superpowers/plans/2026-11-15-studio-contenido-local-ledger.md`

- [ ] **Step 1: Subir la versión del CSS**

En `studio/index.html`, cambia el enlace a `/studio/studio.css?v=20261117-1`.

- [ ] **Step 2: Documentar**

- En `docs/studio.md`: añadir secciones breves **Traducciones** (pendientes, filtro, búsqueda, copiar campo/sección, pestaña Fotos), **Buscar (Ctrl+K)**, **Acciones en lote** (seleccionar todo, Alt en lote, quitar seleccionadas), **Reemplazar una foto**, **Duplicar servicio o caso**, **Ir a un uso desde Biblioteca** y **Copiar tags de ES**.
- En `README.md`: una frase en el párrafo del estudio que nombre traducciones, Ctrl+K, lote, reemplazo y duplicado.
- En el ledger: entrada `Fase 2 (aprobada)` con las funciones nuevas, el resultado de `npm test`, la verificación manual y la versión del CSS.

- [ ] **Step 3: Verificación completa**

Run: `npm test` y `npm run build`.
Expected: suite verde y build correcto. Comprobar en el navegador, con el CSS ya versionado:

1. Traducciones: pendientes EN/PT, filtro, búsqueda, copiar campo y sección, pestaña Fotos.
2. Ctrl+K: búsqueda sin acentos, flechas, Enter, Escape, acciones.
3. Trabajo: seleccionar todo, Alt en lote con numeración, quitar seleccionadas y Deshacer hasta **Limpio**.
4. Biblioteca: reemplazo con confirmación y usos clicables con resaltado.
5. Servicios/Mejores: duplicar y Deshacer.
6. Copiar tags de ES en Inicio, Servicios y Mejores.
7. 1024/1366/1920 sin overflow horizontal y consola sin errores.

- [ ] **Step 4: Cerrar sin publicar**

Confirmar que el estado del estudio vuelve a **Limpio** y que no se ha pulsado **Guardar** ni **Subir**. No se generan nuevos ZIP ni se consumen créditos de Netlify. La fase 3 queda pendiente de su propio plan.
