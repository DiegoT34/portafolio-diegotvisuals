# Estudio — Fase 4A: Trabajo y biblioteca a escala — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans` para implementar este plan tarea a tarea. Los pasos usan checkbox (`- [ ]`).

**Goal:** Hacer manejable la galería con más de un centenar de fotos: búsqueda, filtros de estado, vista de tabla, atajos de teclado, vista ampliada al hover, listas virtualizadas, usos con miniaturas y reemplazo con comparativa.

**Architecture:** Se extraen funciones puras a `studio/work-filters.js` y `studio/virtual-list.js` para poder testearlas sin DOM. `work.js` y `library.js` las consumen y guardan sus preferencias en `ui-state.js`. La UI nueva reutiliza `.filters`, `.toolbar`, `.card` y las variables CSS existentes.

**Tech Stack:** Node.js 20.19+, módulos ES, Vite en middleware, `node:test`, HTML/CSS/JS sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-11-17-studio-calidad-de-vida-ia-design.md` (bloque A).

## Global Constraints

- El proyecto **no es un repositorio git**. El registro es el ledger `docs/superpowers/plans/2026-11-15-studio-contenido-local-ledger.md`.
- No se añaden dependencias; no se ejecuta deploy; no se gastan créditos.
- La suite base está en **118/118**; cada tarea añade pruebas y la deja en verde.
- La UI del estudio está en español; sin cambios en el sitio publicado.
- `ctx.ui.filter/setFilter` usa claves libres; las nuevas se declaran en `DEFAULT.filters` de `ui-state.js`.
- Cualquier preferencia nueva se lee **una sola vez en el mount**, porque `openPanel()` remonta el panel.
- No se llama a `render()` desde el `onChange` de un input de alt: destruiría el foco.
- CSS con caché-busting: esta fase usa `?v=20261117-3`.
- Los tests son `node:test` puros; `work.js`/`library.js` no se importan en tests, por eso la lógica va en módulos separados.

## Review Focus

1. **Combinar búsqueda con un filtro de estado y la categoría:** el resultado debe ser la intersección, no una sustitución. Lo cubre Task 1.
2. **Prefijos de filtro reservados:** `sys:missing-alt`, `sys:unused`, `sys:duplicates` no deben colisionar con ids de categoría reales. Lo cubre Task 1 y Task 3.
3. **Editar el alt en la tabla sin perder el foco ni duplicar historial:** un `update` con debounce, sin `render()` intermedio. Lo cubre Task 4 y verificación manual.
4. **Filas/cartas renderizadas parcialmente:** la selección, el cursor de teclado y el foco deben funcionar sobre la lista completa. Lo cubre Task 5.
5. **Reemplazo con archivo nuevo:** la comparativa es solo visual; el `updateMany` actual no debe cambiar. Lo cubre Task 6.

---

## Task 1: Filtros puros de Trabajo

**Files:**
- Create: `studio/work-filters.js`
- Create: `tests/studio-work-filters.test.js`

**Interfaces:**
- Produces: `duplicateSlugs(items) -> string[]`, `workUsageMap(content) -> Record<slug,{gallery,services,cases}>`, `filterWorkItems({ items, altTexts, usageMap, filter, query }) -> items[]`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crea `tests/studio-work-filters.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { duplicateSlugs, filterWorkItems, workUsageMap } from '../studio/work-filters.js';

const items = [
  { slug: 'a', cat: 'bodas' },
  { slug: 'b', cat: 'retrato' },
  { slug: 'c', cat: 'bodas' },
  { slug: 'c', cat: 'bodas' },
];
const content = () => ({
  works: { items },
  services: [{ id: 's1', media: [{ type: 'image', slug: 'b' }] }],
  bestWorks: [],
  i18n: { es: {}, en: {}, pt: {} },
});

test('duplicateSlugs devuelve los slugs repetidos una sola vez', () => {
  assert.deepEqual(duplicateSlugs(items), ['c']);
});

test('workUsageMap cuenta usos no galería por slug', () => {
  const map = workUsageMap(content());
  assert.equal(map.b.services.length, 1);
  assert.equal(map.a.cases.length, 0);
});

test('filterWorkItems combina búsqueda, categoría y filtros de sistema', () => {
  const altTexts = { a: 'Boda de Ana', b: 'Retrato', c: 'Boda de Luis' };
  const usageMap = workUsageMap(content());
  const base = { items, altTexts, usageMap };

  assert.deepEqual(
    filterWorkItems({ ...base, query: 'boda' }).map((item) => item.slug),
    ['a', 'c', 'c']
  );
  assert.deepEqual(
    filterWorkItems({ ...base, filter: 'bodas' }).map((item) => item.slug),
    ['a', 'c', 'c']
  );
  assert.deepEqual(
    filterWorkItems({ ...base, filter: 'sys:missing-alt', altTexts: { a: 'Boda', b: '' } }).map(
      (item) => item.slug
    ),
    ['b', 'c', 'c']
  );
  assert.deepEqual(
    filterWorkItems({ ...base, filter: 'sys:unused' }).map((item) => item.slug),
    ['a', 'c', 'c']
  );
  assert.deepEqual(
    filterWorkItems({ ...base, filter: 'sys:duplicates' }).map((item) => item.slug),
    ['c', 'c']
  );
  assert.deepEqual(
    filterWorkItems({ ...base, filter: 'bodas', query: 'luis' }).map((item) => item.slug),
    ['c', 'c']
  );
});
```

- [ ] **Step 2: Verificar que falla**

Run: `node --test tests/studio-work-filters.test.js`
Expected: FAIL con módulo no encontrado.

- [ ] **Step 3: Implementar los filtros**

Crea `studio/work-filters.js`:

```js
import { countPhotoUsages } from './ops.js';

const normalize = (value) =>
  String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function duplicateSlugs(items) {
  const counts = new Map();
  items.forEach((item) => counts.set(item.slug, (counts.get(item.slug) ?? 0) + 1));
  return [...counts.entries()].filter(([, count]) => count > 1).map(([slug]) => slug);
}

export function workUsageMap(content) {
  const map = {};
  (content.works?.items ?? []).forEach((item) => {
    map[item.slug] = countPhotoUsages(content, item.slug);
  });
  return map;
}

export function filterWorkItems({ items, altTexts = {}, usageMap = {}, filter = 'todo', query = '' }) {
  const duplicates = new Set(duplicateSlugs(items));
  const needle = normalize(query.trim());
  return items.filter((item) => {
    if (filter === 'sys:missing-alt' && String(altTexts[item.slug] ?? '').trim()) return false;
    if (filter === 'sys:unused') {
      const usage = usageMap[item.slug];
      if (usage && (usage.services.length || usage.cases.length)) return false;
    }
    if (filter === 'sys:duplicates' && !duplicates.has(item.slug)) return false;
    if (!filter.startsWith('sys:') && filter !== 'todo' && item.cat !== filter) return false;
    if (needle && !normalize(`${item.slug} ${altTexts[item.slug] ?? ''}`).includes(needle)) {
      return false;
    }
    return true;
  });
}
```

- [ ] **Step 4: Verificar**

Run: `npm test`
Expected: PASS.

## Task 2: Preferencias nuevas en `ui-state.js`

**Files:**
- Modify: `studio/ui-state.js:6`
- Modify: `tests/studio-ui-state.test.js`

- [ ] **Step 1: Prueba que falla**

Añade a `tests/studio-ui-state.test.js`:

```js
test('round-trip de workQuery y workView con estado antiguo', () => {
  const storage = memoryStorage({
    'dgv-studio-ui-v1': JSON.stringify({ panel: 'trabajo', filters: { work: 'bodas' } }),
  });
  const ui = createUiState({ storage, panels: ['trabajo'] });
  assert.equal(ui.filter('workQuery', ''), '');
  assert.equal(ui.filter('workView', 'grid'), 'grid');
  ui.setFilter('workQuery', 'boda');
  ui.setFilter('workView', 'table');
  const again = createUiState({ storage, panels: ['trabajo'] });
  assert.equal(again.filter('workQuery', ''), 'boda');
  assert.equal(again.filter('workView', 'grid'), 'table');
});
```

- [ ] **Step 2: Verificar que falla**

Run: `node --test tests/studio-ui-state.test.js`
Expected: FAIL porque las claves no existen en los defaults (el round-trip funciona, pero el test también comprueba compatibilidad con JSON antiguo; fallará al no aplicar defaults).

- [ ] **Step 3: Implementar**

En `studio/ui-state.js`, sustituye la línea de `filters` en `DEFAULT`:

```js
  filters: {
    work: 'todo',
    workQuery: '',
    workView: 'grid',
    libraryOnlyUnused: false,
  },
```

- [ ] **Step 4: Verificar**

Run: `npm test`
Expected: PASS.

## Task 3: Buscador y chips en Trabajo

**Files:**
- Modify: `studio/panels/work.js`
- Modify: `studio/studio.css` (solo si hace falta spacing)

**Interfaces:**
- Consumes: `filterWorkItems`, `workUsageMap` de Task 1; `ctx.ui.filter('workQuery')` de Task 2.

- [ ] **Step 1: Estado y HTML**

Junto a `let filter = ...` (línea ~22), añade:

```js
    let query = ctx.ui.filter('workQuery', '');
    const visibleItems = () => {
      const altTexts = Object.fromEntries(
        workItems().map((item) => [
          item.slug,
          LANGS.map((lang) => state().i18n[lang].worksAlts?.[item.slug] ?? '').join(' '),
        ])
      );
      return filterWorkItems({
        items: workItems(),
        altTexts,
        usageMap: workUsageMap(state()),
        filter,
        query,
      });
    };
```

Importa ambas funciones desde `../work-filters.js`.

En la `.toolbar` principal, justo después de `<label class="upload">…</label>`, añade:

```html
        <input id="work-search" type="text" placeholder="Buscar por slug o alt…" aria-label="Buscar fotos" autocomplete="off" />
```

- [ ] **Step 2: Chips en `renderFilters()`**

Tras el `.map` de categorías, añade los chips reservados (los ids no pueden colisionar con categorías porque empiezan por `sys:`):

```js
      const chips = [
        ['sys:missing-alt', 'Sin alt'],
        ['sys:unused', 'Sin usar'],
        ['sys:duplicates', 'Duplicados'],
      ];
      filters.insertAdjacentHTML(
        'beforeend',
        chips
          .map(
            ([id, label]) =>
              `<button type="button" data-filter="${id}" class="${filter === id ? 'is-active' : ''}">${label}</button>`
          )
          .join('')
      );
```

El listener existente de `renderFilters()` ya persiste `filter` con `ctx.ui.setFilter('work', filter)`.

- [ ] **Step 3: Usar el filtro en `render()` y enganchar el buscador**

Sustituye la primera línea de `render()`:

```js
      const items = visibleItems();
```

Añade el listener del buscador junto a los otros al final del mount:

```js
    const search = root.querySelector('#work-search');
    search.value = query;
    search.addEventListener('input', () => {
      query = search.value;
      ctx.ui.setFilter('workQuery', query);
      render();
    });
```

- [ ] **Step 4: Verificar**

Run: `npm test`. En el navegador: buscar `boda`, combinar con categoría **Bodas**, pulsar **Sin alt** y **Duplicados**; los contadores de `#selection` y las tarjetas deben reflejar la intersección. Consola limpia. Sin guardar.

## Task 4: Vista de tabla y alt rápido

**Files:**
- Modify: `studio/panels/work.js`
- Modify: `studio/studio.css`

**Interfaces:**
- Consumes: `ctx.ui.filter('workView')`, `textField` de `fields.js`.

- [ ] **Step 1: Conmutador y estado**

Junto a `let query`, añade `let view = ctx.ui.filter('workView', 'grid');`.

En la toolbar, tras el buscador:

```html
        <button id="view-grid" type="button" class="${view === 'grid' ? 'is-active' : ''}">Cuadrícula</button>
        <button id="view-table" type="button" class="${view === 'table' ? 'is-active' : ''}">Tabla</button>
```

Listeners:

```js
    function setView(next) {
      view = next;
      ctx.ui.setFilter('workView', next);
      root.querySelector('#view-grid').classList.toggle('is-active', next === 'grid');
      root.querySelector('#view-table').classList.toggle('is-active', next === 'table');
      render();
    }
    root.querySelector('#view-grid').addEventListener('click', () => setView('grid'));
    root.querySelector('#view-table').addEventListener('click', () => setView('table'));
```

- [ ] **Step 2: Render de tabla**

Extrae el `.map` actual de `render()` a `renderCards(items)` y añade:

```js
    function renderRows(items) {
      const headers = ['Foto', 'Categoría', 'Alt', 'Usos', 'Acciones'];
      return `<table class="work-table">
        <thead><tr>${headers.map((header) => `<th>${header}</th>`).join('')}</tr></thead>
        <tbody>${items
          .map((item) => {
            const usage = workUsageMap(state())[item.slug] ?? { gallery: 0, services: [], cases: [] };
            return `<tr data-slug="${item.slug}" tabindex="0" class="${selected.has(item.slug) ? 'is-selected' : ''}">
              <td><img src="/img/works/${item.slug}-480.webp" alt="" loading="lazy" /><span>${item.slug}</span></td>
              <td>${catLabel(item.cat)}</td>
              <td class="work-table__alt"></td>
              <td>${usage.gallery} galería · ${usage.services.length} servicios · ${usage.cases.length} casos</td>
              <td><button type="button" data-alt="${item.slug}">Alt</button><button type="button" data-remove="${item.slug}">Quitar</button></td>
            </tr>`;
          })
          .join('')}</tbody>
      </table>`;
    }
```

En `render()`, sustituye el destino de `grid.innerHTML`:

```js
      grid.className = view === 'table' ? 'work-table-wrap' : 'grid';
      grid.innerHTML = view === 'table' ? renderRows(items) : renderCards(items);
```

- [ ] **Step 3: Edición rápida del alt y reutilización de acciones**

En `bindCards()`, haz que los selectores funcionen tanto para `.card` como para `tr` (cámbialos por `grid.querySelectorAll('[data-slug]')`). Tras crear cada nodo, si `view === 'table'`, monta el campo:

```js
        const altCell = node.querySelector('.work-table__alt');
        if (altCell) {
          altCell.append(
            textField({
              label: '',
              value: state().i18n.es.worksAlts?.[node.dataset.slug] ?? '',
              onChange: (value) => {
                ctx.store.update('i18n', (i18n) => {
                  if (!i18n.es.worksAlts) i18n.es.worksAlts = {};
                  i18n.es.worksAlts[node.dataset.slug] = value;
                });
              },
            })
          );
        }
```

**No llames a `render()` en ese `onChange`.** El campo ya tiene debounce de 250 ms y `studio.js` vuelca el campo activo antes de Guardar.

- [ ] **Step 4: CSS**

Añade en `studio/studio.css`, después de `.card__actions`:

```css
.work-table-wrap { margin: 14px 0; }
.work-table { width: 100%; border-collapse: collapse; border: 1px solid var(--line-soft); border-radius: var(--radius); background: var(--panel-2); }
.work-table th, .work-table td { padding: 8px 10px; border-bottom: 1px solid var(--line-soft); text-align: left; font-size: 12px; vertical-align: middle; }
.work-table th { color: var(--muted); font-size: 11px; font-weight: 700; letter-spacing: .07em; text-transform: uppercase; cursor: pointer; }
.work-table tbody tr:hover { background: rgba(199, 215, 217, .06); }
.work-table tr.is-selected { background: rgba(199, 215, 217, .10); box-shadow: inset 3px 0 0 var(--accent); }
.work-table tr.is-cursor { outline: 2px solid var(--accent); outline-offset: -2px; }
.work-table img { width: 56px; height: 42px; object-fit: cover; border-radius: 6px; margin-right: 8px; }
.work-table__alt { min-width: 220px; }
.work-table__alt .field { margin: 0; }
.work-table__alt input { padding: 6px 8px; font-size: 12px; }
```

- [ ] **Step 5: Verificar**

Run: `npm test`. En el navegador: cambiar a **Tabla**, mantener el foco mientras se escribe en un alt, comprobar que el indicador de cambios se enciende y que Ctrl+Z lo revierte. Cambiar a Cuadrícula y recargar: la preferencia debe persistir. Sin guardar.

## Task 5: Atajos, hover y virtualización

**Files:**
- Create: `studio/virtual-list.js`
- Create: `tests/studio-virtual-list.test.js`
- Modify: `studio/panels/work.js`
- Modify: `studio/studio.css`

**Interfaces:**
- Produces: `windowedRange({ total, scrollTop, height, itemHeight, columns = 1, overscan = 3 }) -> { start, end }`.

- [ ] **Step 1: Prueba de la ventana visible**

Crea `tests/studio-virtual-list.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { windowedRange } from '../studio/virtual-list.js';

test('windowedRange calcula el trozo visible con margen', () => {
  assert.deepEqual(
    windowedRange({ total: 100, scrollTop: 400, height: 200, itemHeight: 40, overscan: 2 }),
    { start: 8, end: 17 }
  );
});

test('windowedRange respeta los límites y las columnas', () => {
  assert.deepEqual(windowedRange({ total: 10, scrollTop: 0, height: 100, itemHeight: 40 }), { start: 0, end: 7 });
  assert.deepEqual(
    windowedRange({ total: 50, scrollTop: 0, height: 200, itemHeight: 50, columns: 2 }),
    { start: 0, end: 14 }
  );
});
```

- [ ] **Step 2: Verificar que falla**

Run: `node --test tests/studio-virtual-list.test.js`
Expected: FAIL con módulo no encontrado.

- [ ] **Step 3: Implementar**

Crea `studio/virtual-list.js`:

```js
export function windowedRange({ total, scrollTop = 0, height = 600, itemHeight = 40, columns = 1, overscan = 3 }) {
  if (total <= 0) return { start: 0, end: 0 };
  const perRow = Math.max(1, columns);
  const rowHeight = Math.max(1, itemHeight);
  const firstRow = Math.floor(scrollTop / rowHeight);
  const rowsVisible = Math.ceil(height / rowHeight);
  const start = Math.max(0, (firstRow - overscan) * perRow);
  const end = Math.min(total, (firstRow + rowsVisible + overscan) * perRow);
  return { start, end };
}
```

- [ ] **Step 4: Atajos de teclado**

Junto al final del mount, antes del `render()` inicial, añade:

```js
    let cursorIndex = 0;
    function focusCursor() {
      const items = visibleItems();
      if (!items.length) return;
      cursorIndex = Math.min(cursorIndex, items.length - 1);
      const node = [...grid.querySelectorAll('[data-slug]')].find(
        (element) => element.dataset.slug === items[cursorIndex].slug
      );
      if (node) {
        node.classList.add('is-cursor');
        node.scrollIntoView({ block: 'nearest' });
      }
    }
    function removeOne(slug) {
      ctx.store.updateMany(['works', 'i18n'], (next) => removeGalleryItem(next, slug));
      selected.delete(slug);
      render();
      ctx.toast(`Foto ${slug} quitada.`, {
        actionLabel: 'Deshacer',
        timeout: 5000,
        onAction: () => ctx.undoLast(),
      });
    }

    document.addEventListener('keydown', (event) => {
      if (currentPanel !== 'trabajo') return;
      if (event.target.closest('input, textarea, select, [contenteditable]')) return;
      if (document.querySelector('dialog[open]')) return;
      const items = visibleItems();
      if (!items.length) return;
      const key = event.key.toLowerCase();
      if (key === 'j') cursorIndex = Math.min(cursorIndex + 1, items.length - 1);
      else if (key === 'k') cursorIndex = Math.max(cursorIndex - 1, 0);
      else if (key === 'enter') {
        event.preventDefault();
        openAlt(items[cursorIndex].slug);
        return;
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        removeOne(items[cursorIndex].slug);
        return;
      } else if (/^[1-9]$/.test(key)) {
        const cat = state().works.categories.filter((item) => item.id !== 'todo')[Number(key) - 1];
        if (!cat) return;
        ctx.store.updateMany(['works'], (next) => setGalleryCategory(next, [items[cursorIndex].slug], cat.id));
        render();
        return;
      } else return;
      event.preventDefault();
      focusCursor();
    });
```

`currentPanel` no está en `ctx`; añade a `ctx` en `studio.js` un getter `currentPanel: () => currentPanel` y úsalo aquí como `ctx.currentPanel() !== 'trabajo'`. Esta es la única edición necesaria en `studio.js` para este bloque.

Extrae el cuerpo del listener `[data-remove]` de `bindCards()` para que llame a `removeOne(card.dataset.slug)`.

- [ ] **Step 5: Hover preview**

Añade en `bindCards()`, para cada nodo:

```js
        node.addEventListener('mouseover', (event) => showHover(node.dataset.slug, event));
        node.addEventListener('mousemove', (event) => moveHover(event));
        node.addEventListener('mouseout', hideHover);
```

Y las funciones locales:

```js
    let hoverNode = null;
    function showHover(slug, event) {
      if (!hoverNode) {
        hoverNode = document.createElement('div');
        hoverNode.id = 'work-hover';
        hoverNode.innerHTML = '<img alt="" />';
        document.body.append(hoverNode);
      }
      hoverNode.querySelector('img').src = `/img/works/${slug}-480.webp`;
      hoverNode.hidden = false;
      moveHover(event);
    }
    function moveHover(event) {
      if (!hoverNode) return;
      hoverNode.style.left = `${Math.min(event.clientX + 16, innerWidth - 280)}px`;
      hoverNode.style.top = `${Math.min(event.clientY + 16, innerHeight - 220)}px`;
    }
    function hideHover() {
      if (hoverNode) hoverNode.hidden = true;
    }
```

CSS:

```css
#work-hover { position: fixed; z-index: 25; width: 260px; padding: 6px; pointer-events: none; border: 1px solid var(--line); border-radius: var(--radius); background: var(--panel); box-shadow: var(--shadow); }
#work-hover img { width: 100%; display: block; border-radius: 6px; }
#work-hover[hidden] { display: none; }
.card.is-cursor { outline: 2px solid var(--accent); outline-offset: 2px; }
```

- [ ] **Step 6: Virtualización**

En `render()`, antes de pintar, calcula el trozo:

```js
      const scrollTop = grid.parentElement?.scrollTop ?? 0;
      const height = grid.parentElement?.clientHeight ?? innerHeight;
      const itemHeight = view === 'table' ? 60 : 210;
      const columns = view === 'grid' ? Math.max(1, Math.floor(grid.clientWidth / 184)) : 1;
      const { start, end } = windowedRange({ total: items.length, scrollTop, height, itemHeight, columns });
      const visible = items.slice(start, end);
```

Pinta `visible` en vez de `items`, y añade un listener de scroll en `#panel` (el contenedor real con `overflow:auto`) que vuelva a llamar a `render()` con throttling por `requestAnimationFrame`. Para no perder la selección, `renderCards`/`renderRows` ya leen `selected` y añaden `.is-selected`.

**Ruling registrada en el ledger:** la virtualización usa alturas estimadas por fila/carta; con fuentes muy grandes puede recortar una fila, compensado con `overscan: 3`.

- [ ] **Step 7: Verificar**

Run: `npm test`. En el navegador: J/K recorre fotos, Enter abre el alt, Supr quita con Deshacer, `1` asigna categoría; hover amplía sin abrir lightbox; al hacer scroll en Trabajo el DOM mantiene ~20 nodos aunque haya 100+ fotos. Consola limpia. Sin guardar.

## Task 6: Biblioteca con miniaturas de contexto y comparativa

**Files:**
- Modify: `studio/panels/library.js`
- Modify: `studio/studio.css`

- [ ] **Step 1: Miniatura del uso**

En `usageEntriesOf`, añade `thumb` a cada entrada:

```js
        // galería
        thumb: `/img/works/${image.slug}-480.webp`,
        // servicio
        thumb:
          service.media?.find((media) => media.type === 'image')?.slug
            ? `/img/works/${service.media.find((media) => media.type === 'image').slug}-480.webp`
            : `/video/${service.media?.[0]?.poster ?? ''}`,
        // caso
        thumb: `/img/works/${item.slug}-480.webp`,
```

En el HTML del botón `.usage`, antepón `<img class="usage__thumb" src="${entry.thumb}" alt="" loading="lazy" />` a `${entry.label}`.

CSS:

```css
.usage__thumb { width: 22px; height: 22px; object-fit: cover; border-radius: 4px; vertical-align: -6px; margin-right: 5px; }
```

- [ ] **Step 2: Comparativa antes de reemplazar**

Sustituye el `if (!confirm(message)) return;` del flujo de reemplazo por un diálogo. El `updateMany` posterior queda intacto:

```js
      const url = URL.createObjectURL(file);
      const dialog = document.createElement('dialog');
      dialog.innerHTML = `<h3>Reemplazar ${oldSlug}</h3>
        <div class="compare">
          <figure><img src="/img/works/${oldSlug}-480.webp" alt="Foto anterior"><figcaption>Antes</figcaption></figure>
          <figure><img src="${url}" alt="Archivo nuevo"><figcaption>Después</figcaption></figure>
        </div>
        <p class="hint">${message}</p>
        <menu><button value="cancel">Cancelar</button><button id="apply-replace" type="button" class="primary">Reemplazar</button></menu>`;
      root.append(dialog);
      dialog.addEventListener('close', () => {
        URL.revokeObjectURL(url);
        dialog.remove();
      });
      dialog.querySelector('#apply-replace').addEventListener('click', () => {
        dialog.close();
        ctx.store.updateMany(['works', 'services', 'bestWorks', 'i18n'], (next) =>
          replacePhotoReferences(next, oldSlug, entry.slug)
        );
        renderLibrary();
        ctx.refreshPreview({ section: 'trabajo' });
        ctx.toast(`Foto ${oldSlug} reemplazada por ${entry.slug}. Guarda los cambios.`, {
          actionLabel: 'Deshacer',
          timeout: 5000,
          onAction: () => ctx.undoLast(),
        });
      });
      dialog.showModal();
```

CSS:

```css
.compare { display: flex; gap: 12px; }
.compare figure { margin: 0; flex: 1; }
.compare img { width: 100%; border-radius: 8px; }
.compare figcaption { color: var(--muted); font-size: 11px; text-align: center; }
```

- [ ] **Step 3: Verificar**

Run: `npm test`. En el navegador: los usos muestran miniaturas; el reemplazo abre antes/después, Cancelar no cambia nada y Reemplazar mantiene el toast con Deshacer (con respuesta de subida simulada). Sin guardar.

## Task 7: Cierre del bloque

**Files:**
- Modify: `studio/index.html`
- Modify: `README.md`, `docs/studio.md`, ledger

- [ ] **Step 1: Documentar y versionar**

Sube el CSS a `?v=20261117-3`. Añade a `docs/studio.md` un apartado **Trabajo a escala** con búsqueda, chips, tabla, atajos, hover y virtualización; y amplía **Reemplazar una foto** con la comparativa. Añade una frase en README. Registra la entrada `Fase 4A` en el ledger con resultados y la ruling de alturas estimadas.

- [ ] **Step 2: Verificación final**

Run: `npm test` y `npm run build`. En el navegador: comprobar los cinco puntos del Review Focus, 1024/1366/1920 sin overflow, consola limpia, estado **Limpio**, sin deploy.
