# Estudio — Fase 4C: orientación visual — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans` para implementar este plan tarea a tarea. Los pasos usan checkbox (`- [ ]`).

**Goal:** Dar contexto al abrir el estudio y hacer visible la relación entre edición y sitio: panel Resumen, badges por panel, resaltar campo ↔ preview, vista flotante, barras de cobertura y copiar ES global.

**Architecture:** Se centralizan los mapas sección→panel en `studio/overview.js` (módulo puro, importable también desde Node). `preview.js` gana `highlight(path)` con estilos inline en el iframe para no tocar `css/` del sitio. `studio.js` pasa de vista booleana a tres estados y calcula badges desde el último **Revisar** y del preflight.

**Tech Stack:** Node.js 20.19+, módulos ES, Vite en middleware, `node:test`, HTML/CSS/JS sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-11-17-studio-calidad-de-vida-ia-design.md` (bloque C).

## Global Constraints

- Sin git: el registro es `docs/superpowers/plans/2026-11-15-studio-contenido-local-ledger.md`.
- Sin deploy, sin publicar, sin dependencias nuevas, sin cambios en `js/`, `css/` ni `index.html` del sitio publicado.
- Suite base **135/135**; cada tarea añade pruebas y la deja en verde.
- Convención de ruta para el resaltado: la misma que usa `data-i18n` en el sitio (`hero.rolesText`), **sin** prefijo `i18n.<lang>.`.
- El resaltado dentro del iframe se aplica con estilos inline; se quita a los 2,5 s.
- Ciclo del botón de vista: **normal → flotante → oculto → normal**; la clave `dgv-studio-preview` acepta valores antiguos `'1'/'0'`.
- CSS con caché-busting: este bloque usa `?v=20261117-6`.
- Todo mecanismo nuevo falla en silencio si el iframe no está disponible.

## Review Focus

1. **Campo con ruta inexistente en el sitio:** `highlight()` no debe lanzar error (meta.*, worksAlts, marquee.roles). Lo cubre Task 4.
2. **Badges antes de pulsar Revisar y después:** deben mostrar recuentos coherentes y el clic abrir el informe filtrado al panel. Lo cubre Task 3.
3. **Vista flotante:** el iframe sigue cargado y recibe resaltado; al recargar se restaura el modo. Lo cubre Task 5.
4. **Copiar todo desde ES / EN→PT:** un solo `update` por acción, deshacible y con etiqueta en el historial. Lo cubre Task 6.
5. **Resumen con datos desactualizados:** métricas derivadas del store y del estado de publicación vigente; sin llamadas nuevas a Netlify. Lo cubre Task 2.

---

## Task 1: Mapas centralizados

**Files:**
- Create: `studio/overview.js`
- Create: `tests/studio-overview.test.js`

**Interfaces:**
- Produces: `SECTION_BY_PANEL`, `PANEL_BY_SECTION`, `panelForPath(path)`.

- [ ] **Step 1: Pruebas que fallan**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { panelForPath, PANEL_BY_SECTION, SECTION_BY_PANEL } from '../studio/overview.js';

test('panelForPath mapea rutas del validador y de i18n', () => {
  assert.equal(panelForPath('i18n.es.hero.rolesText'), 'inicio');
  assert.equal(panelForPath('i18n.en.worksAlts.mg-0004'), 'trabajo');
  assert.equal(panelForPath('site.email'), 'contacto');
  assert.equal(panelForPath('works.items[0].slug'), 'trabajo');
  assert.equal(panelForPath('bestWorks[0].slug'), 'mejores');
  assert.equal(panelForPath('library.mg-0004'), null);
  assert.equal(panelForPath(''), null);
});

test('los mapas son recíprocos en las secciones principales', () => {
  assert.equal(PANEL_BY_SECTION.hero, 'inicio');
  assert.equal(SECTION_BY_PANEL.trabajo, 'trabajo');
  assert.equal(SECTION_BY_PANEL.ajustes, null);
});
```

- [ ] **Step 2: Verificar que falla**

Run: `node --test tests/studio-overview.test.js`
Expected: FAIL con módulo no encontrado.

- [ ] **Step 3: Implementar**

Crea `studio/overview.js` con los tres mapas (mismo contenido que hoy `preview.js:1-14`, `settings.js:5-20` y `studio.js:297-317`), más:

```js
export function panelForPath(path) {
  if (!path) return null;
  if (path.startsWith('i18n.')) {
    const parts = path.split('.');
    const section = parts[1] === 'es' || parts[1] === 'en' || parts[1] === 'pt' ? parts[2] : parts[1];
    return PANEL_BY_SECTION[section] ?? null;
  }
  if (path.startsWith('site.')) return 'contacto';
  if (path.startsWith('works.')) return 'trabajo';
  if (path.startsWith('reels')) return 'reels';
  if (path.startsWith('services')) return 'servicios';
  if (path.startsWith('bestWorks')) return 'mejores';
  if (path.startsWith('skills.')) return 'skills';
  return null;
}
```

- [ ] **Step 4: Refactorizar consumidores**

En `preview.js`, `settings.js` y `studio.js`, importa los mapas desde `./overview.js` y elimina las copias locales. `panelForPath` de `studio.js` se sustituye por el importado.

- [ ] **Step 5: Verificar**

Run: `npm test` → suite en verde.

## Task 2: Panel Resumen

**Files:**
- Create: `studio/panels/overview.js`
- Modify: `studio/panels/index.js`, `studio/ui-state.js`

**Interfaces:**
- Consumes: `coverage`, `sectionCoverage` de `state.js`; `ctx` con `store`, `openPanel`, `actions.settings`.

- [ ] **Step 1: Panel**

Crea `studio/panels/overview.js`:

```js
import { coverage } from '../state.js';

export default {
  label: 'Resumen',
  keys: [],
  mount(root, ctx) {
    const state = ctx.store.get();
    const covers = coverage(state.i18n);
    const pending =
      (covers.en?.pending ?? 0) + (covers.pt?.pending ?? 0);
    const metrics = [
      ['Fotos', state.works?.items?.length ?? 0, 'trabajo'],
      ['Sin alt ES', Object.entries(state.i18n?.es?.worksAlts ?? {}).filter(
        ([slug]) => !(state.i18n.es.worksAlts[slug] ?? '').trim()
      ).length, 'trabajo'],
      ['Traducciones pendientes', pending, 'traducciones'],
      ['Servicios', state.services?.length ?? 0, 'servicios'],
      ['Casos', state.bestWorks?.length ?? 0, 'mejores'],
      ['Reels', state.reels?.length ?? 0, 'reels'],
    ];
    root.innerHTML = `<h2>Resumen</h2><p class="hint">Estado del contenido y atajos para seguir trabajando.</p><div class="grid" id="overview-grid"></div>`;
    const grid = root.querySelector('#overview-grid');
    metrics.forEach(([label, value, panel]) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'card metric';
      card.innerHTML = `<strong></strong><span></span>`;
      card.querySelector('strong').textContent = String(value);
      card.querySelector('span').textContent = label;
      card.addEventListener('click', () => ctx.openPanel(panel));
      grid.append(card);
    });
  },
};
```

Regístralo **primero** en `panels/index.js`: `resumen: overview,`. En `ui-state.js`, cambia el `panel` por defecto a `'resumen'` en `DEFAULT` y en el fallback de panel inválido. Los usuarios con `panel:'inicio'` guardado conservan su preferencia.

CSS: `.metric { align-items: flex-start; text-align: left; } .metric strong { font-size: 24px; }`.

- [ ] **Step 2: Verificar**

Run: `npm test`. En el navegador con `localStorage` limpio: primer panel **Resumen** con seis tarjetas y clics que abren el panel correspondiente. Sin guardar.

## Task 3: Badges por panel e informe filtrado

**Files:**
- Modify: `scripts/studio/preflight.mjs`, `tests/studio-preflight.test.js`, `studio/studio.js`, `studio/studio.css`

**Interfaces:**
- Consumes: `panelForPath` de Task 1.
- Produces: `byPanel: string[]` en cada check del preflight.

- [ ] **Step 1: `byPanel` en preflight con prueba**

Añade a `tests/studio-preflight.test.js`:

```js
test('los checks llevan los paneles afectados', () => {
  const input = base();
  input.dirtyKeys = ['works'];
  const result = buildPreflight(input);
  assert.deepEqual(result.blocking.find((item) => item.id === 'unsaved').byPanel, ['trabajo']);
});
```

En `preflight.mjs`, amplía el factory y calcula `byPanel` para cada check: `unsaved` desde `dirtyKeys.map(panelForPath)`, `validation` desde `errors.map(e=>panelForPath(e.path))`, `translations`/`same-as-es` → `['traducciones']`, `missing-alts` → `['trabajo']`, `large-originals` → `['biblioteca']`, `no-token`/`no-credits`/`credits`/`last-deploy` → `['ajustes']`. Filtra nulos y deduplica.

- [ ] **Step 2: Badges en la nav**

Guarda `let lastReport = null;` en `studio.js` y asígnale el resultado en `runCheck()`. En `renderStatus()`, además del punto `.is-dirty`, calcula para cada botón:

```js
const counts = { errors: 0, warnings: 0 };
[...(lastReport?.errors ?? []).map((e) => ({ ...e, kind: 'errors' })),
 ...(lastReport?.warnings ?? []).map((w) => ({ ...w, kind: 'warnings' }))]
  .filter((item) => panelForPath(item.path) === id)
  .forEach((item) => { counts[item.kind] += 1; });
const badge = button.querySelector('.nav-badge');
badge.textContent = counts.errors || counts.warnings
  ? `${counts.errors}/${counts.warnings}` : '';
badge.hidden = !badge.textContent;
```

Si `lastReport` es `null`, usa `preflightReport` checks con `byPanel.includes(id)`. Añade `<span class="nav-badge" hidden></span>` al crear cada botón en la nav.

- [ ] **Step 3: Revisar filtrado**

Cambia `showReport(result)` por `showReport(result, { panel = null } = {})` y filtra `errors`/`warnings` con `panelForPath` cuando `panel` no sea `null`. El badge llama a `showReport(lastReport, { panel: id })`. Estilos: `.nav button .nav-badge { margin-left:auto; font-size:10px; color:var(--danger); }`.

- [ ] **Step 4: Verificar**

Run: `npm test`. En navegador: **Revisar** → badges con `errores/avisos`; clic en un badge → diálogo solo con ese panel. Sin publicar.

## Task 4: Resaltar campo ↔ vista previa

**Files:**
- Modify: `studio/preview.js`, `tests/studio-preview.test.js`, `studio/fields.js`, `studio/panels/translations.js`, `studio/panels/home.js`, `studio/studio.js`

**Interfaces:**
- Produces: `highlight(path)` en el controlador y `ctx.highlightPreview(path)`.

- [ ] **Step 1: Prueba del highlight**

Amplía `fakeFrame` en `tests/studio-preview.test.js` con `querySelector` que devuelva un nodo falso (`classList.add/remove`, `scrollIntoView`, `style` mutable) y registre las llamadas. Tests:
- `highlight('hero.rolesText')` añade estilo y hace scroll.
- `highlight('no.existe')` no lanza y no registra scroll.
- con `readyState==='loading'`, se aplica tras `onLoad()`.

- [ ] **Step 2: Implementar en `preview.js`**

Dentro de `createPreviewController`, añade `pendingHighlight` y:

```js
function tryHighlight(path) {
  const doc = getFrame()?.contentDocument;
  if (!path || !doc || doc.readyState === 'loading') return false;
  const el = doc.querySelector(
    `[data-i18n="${CSS.escape(path)}"], [data-i18n-html="${CSS.escape(path)}"]`
  );
  if (!el) return false;
  const previous = el.getAttribute('style') ?? '';
  el.style.outline = '2px solid #c7d7d9';
  el.style.outlineOffset = '2px';
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  setTimeout(() => el.setAttribute('style', previous), 2500);
  return true;
}
function highlight(path) {
  pendingHighlight = tryHighlight(path) ? null : path;
}
// en onLoad(): if (pendingHighlight) { tryHighlight(pendingHighlight); pendingHighlight = null; }
return { request, reload, onLoad, highlight };
```

- [ ] **Step 3: Cablear campos**

En `textField`, acepta `onFocus = null` y registra `input.addEventListener('focus', () => onFocus?.())`. En `translations.js`, crea el campo en una variable y añade `field.input.addEventListener('focus', () => ctx.highlightPreview(row.path))`. En `home.js`, pasa `onFocus: () => ctx.highlightPreview(path)` en los `textField` de hero/nav/footer (las rutas ya están disponibles en esas llamadas).

En `studio.js`, añade al `ctx`: `highlightPreview: (path) => previewController.highlight(path)`.

- [ ] **Step 4: Verificar**

Run: `npm test`. En navegador: enfocar `hero.rolesText` en Traducciones → el iframe hace scroll y resalta; enfocar una ruta inexistente → sin errores de consola.

## Task 5: Vista previa de tres estados

**Files:**
- Modify: `studio/studio.js`, `studio/studio.css`, `studio/index.html`

**Interfaces:**
- Consumes: `setPreviewVisible` existente; reemplazado por `setPreviewMode(mode, { reload })`.

- [ ] **Step 1: Modo**

Sustituye `setPreviewVisible` por:

```js
const MODES = ['normal', 'floating', 'hidden'];
function loadPreviewMode() {
  let value = 'normal';
  try { value = localStorage.getItem('dgv-studio-preview') ?? 'normal'; } catch {}
  if (value === '1') return 'normal';
  if (value === '0') return 'hidden';
  return MODES.includes(value) ? value : 'normal';
}
function setPreviewMode(mode, { reload = false } = {}) {
  studioRoot.classList.toggle('preview-off', mode === 'hidden');
  studioRoot.classList.toggle('preview-floating', mode === 'floating');
  preview.hidden = mode === 'hidden';
  const next = MODES[(MODES.indexOf(mode) + 1) % MODES.length];
  togglePreview.title = mode === 'hidden' ? 'Mostrar vista previa' : `Vista actual: ${mode}. Siguiente: ${next}`;
  togglePreview.setAttribute('aria-expanded', String(mode !== 'hidden'));
  togglePreview.querySelector('.long').textContent =
    mode === 'normal' ? 'Vista flotante' : mode === 'floating' ? 'Ocultar vista' : 'Mostrar vista';
  togglePreview.querySelector('.short').textContent =
    mode === 'normal' ? 'Flotar' : mode === 'floating' ? 'Ocultar' : 'Vista';
  try { localStorage.setItem('dgv-studio-preview', mode); } catch {}
  if (mode !== 'hidden' && reload) refreshPreview();
}
```

`refreshPreview` debe devolver solo si `preview.hidden` (sin cambios). Actualiza los tres call sites: listener de `#toggle-preview` → `setPreviewMode(MODES[(MODES.indexOf(currentMode())+1)%3], {reload:true})`; `ctx.actions.togglePreview` → mismo ciclo; init → `setPreviewMode(loadPreviewMode())`. Guarda `let previewMode = loadPreviewMode();` y una función `currentMode()` que lo devuelve; `setPreviewMode` actualiza esa variable.

- [ ] **Step 2: CSS**

Junto a la sección “Vista previa”:

```css
.studio.preview-floating { grid-template-columns: 244px minmax(0, 1fr); }
.studio.preview-floating .preview {
  position: fixed; left: 20px; bottom: 20px;
  width: min(420px, 40vw); height: min(300px, 38vh);
  z-index: 28; border: 1px solid var(--line);
  border-radius: 12px; box-shadow: var(--shadow); overflow: hidden;
}
```

Coloca la regla **después** de los media queries de 1100/820 para que gane.

- [ ] **Step 3: Verificar**

Run: `npm test`. En navegador: clic en el botón cycles normal→flotante→oculto→normal; en flotante el iframe sigue visible y responde a `highlight`; recargar conserva el modo. Sin publicar.

## Task 6: Barras de cobertura y copiar ES global

**Files:**
- Modify: `studio/panels/settings.js`, `studio/studio.css`, `studio/fields.js` o paneles con pestañas (`home.js`, `services.js`, `best.js`, `about.js`, `contact.js`), `studio/panels/translations.js`

**Interfaces:**
- Consumes: `sectionCoverage`, `getAtPath`, `setAtPath`.

- [ ] **Step 1: Barras**

En la tabla de `settings.js`, sustituye cada celda EN/PT por el número existente más `<span class="coverage__bar"><span style="width:${percent}%"></span></span>`, donde `percent = Math.round(100 * translated / (total || 1))`. CSS:

```css
.coverage__bar { display:block; height:4px; margin-top:4px; border-radius:99px; background:#0e1416; overflow:hidden; }
.coverage__bar span { display:block; height:100%; background:var(--accent); }
```

- [ ] **Step 2: Copiar todo desde ES**

Añade a `studio/fields.js` (importa `getAtPath`/`setAtPath` desde `./state.js`):

```js
export function copySectionFromEs(ctx, i18n, lang, sections, label = 'Copiar ES') {
  const keys = new Set();
  sections.forEach((section) => {
    const walk = (node, prefix) => Object.entries(node ?? {}).forEach(([key, value]) => {
      const path = prefix ? `${prefix}.${key}` : key;
      if (typeof value === 'string') keys.add(path);
      else if (value && typeof value === 'object' && key !== 'a11y') walk(value, path);
    });
    walk(i18n.es?.[section], section);
  });
  ctx.store.update('i18n', (next) => {
    keys.forEach((path) => setAtPath(next[lang], path, getAtPath(i18n.es, path)));
  }, { label });
}
```

En `home.js` (panel con pestañas) añade un botón **Copiar todo desde ES** junto a las pestañas que llame a `copySectionFromEs(ctx, state().i18n, lang, ['hero','nav','marquee','footer','meta'])` y vuelva a `render()`. Repite en `services.js` (`['services']`), `best.js` (`['best']`), `about.js` y `contact.js` (`['about']`, `['contact']`) con sus secciones.

En `translations.js`, añade **Copiar EN → PT** junto al botón de grupo: solo si `lang === 'pt'`, recorre `groupRows.filter(r=>r.pending)` y en un solo `update('i18n', …)` copia `getAtPath(i18n.en, row.path)` a `i18n.pt`, con `label: 'Copiar EN → PT'`.

- [ ] **Step 3: Verificar**

Run: `npm test`. En navegador: EN con campos vacíos → **Copiar todo desde ES** rellena y el historial dice “Copiar ES”; en Traducciones, **Copiar EN → PT** rellena los pendientes y se deshace de una vez. Sin guardar.

## Task 7: Cierre del bloque

**Files:**
- Modify: `studio/index.html` (CSS a `?v=20261117-6`), README, `docs/studio.md`, ledger.

- [ ] **Step 1: Documentar**

Explica Resumen, badges, resaltado campo↔preview, tres estados de vista, barras de cobertura y copiar ES/EN→PT.

- [ ] **Step 2: Verificación final**

Run: `npm test` y `npm run build`. Comprobar los cinco puntos del Review Focus, 12 paneles (ahora 13), 1024/1366/1920 sin overflow, consola limpia, estado **Limpio**, sin deploy.
