# Estudio — Fase 4B: seguridad y confianza — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans` para implementar este plan tarea a tarea. Los pasos usan checkbox (`- [ ]`).

**Goal:** Evitar perder trabajo al recargar, hacer audible y navegable el historial de cambios, anticipar avisos de validación y estado de publicación, y permitir reintentar subidas fallidas.

**Architecture:** Módulos puros nuevos (`studio/draft.js`, `studio/inline-validation.js`) y extensiones del store para etiquetar entradas de historial. La cola de subidas conserva la función `run` para reintentar. El preflight se calcula en segundo plano y se muestra en la cabecera.

**Tech Stack:** Node.js 20.19+, módulos ES, Vite en middleware, `node:test`, HTML/CSS/JS sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-11-17-studio-calidad-de-vida-ia-design.md` (bloque B).

## Global Constraints

- Sin git: el registro es `docs/superpowers/plans/2026-11-15-studio-contenido-local-ledger.md`.
- Sin deploy, sin publicar, sin gastar créditos, sin dependencias nuevas.
- Suite base **126/126**; cada tarea añade pruebas y la deja en verde.
- `localStorage` del estudio usa `dgv-studio-ui-v1`; el borrador usa una clave separada `dgv-studio-draft-v1`.
- Si `localStorage` falla o está lleno, todo sigue funcionando en memoria.
- No se escribe nunca en `content/` fuera del botón **Guardar**.
- CSS con caché-busting: este bloque usa `?v=20261117-4`.
- Los tests son puros; los módulos con DOM se prueban con dependencias inyectadas.

## Review Focus

1. **Borrador con cambios sin guardar:** debe recuperarse tras recargar y desaparecer al guardar o descartar; si `localStorage` lanza, el estudio no se bloquea. Lo cubre Task 1.
2. **Historial etiquetado:** cada `update/updateMany` debe poder llevar `label`; `undo` devuelve esa etiqueta y saltar varios pasos revierte exactamente hasta ahí. Lo cubre Task 2.
3. **Validación temprana sin bloquear:** los avisos en campos no deben impedir guardar ni duplicar la validación completa. Lo cubre Task 3.
4. **Preflight en segundo plano:** no debe llamar a Netlify ni publicar; el resultado debe refrescarse tras guardar. Lo cubre Task 4.
5. **Reintentar una subida fallida:** debe volver a ejecutar la misma petición con la misma etiqueta y tipo, sin duplicar el ítem fallido en la vista. Lo cubre Task 5.

---

## Task 1: Borrador recuperable

**Files:**
- Create: `studio/draft.js`
- Create: `tests/studio-draft.test.js`
- Modify: `studio/studio.js`, `studio/index.html`

**Interfaces:**
- Produces: `createDraft({ storage, key = 'dgv-studio-draft-v1', now = () => Date.now() })` con `save(changes, ttlMs=5000)`, `load()`, `clear()`, `isNewer(savedAt, contentAt)`.

- [ ] **Step 1: Pruebas que fallan**

Crea `tests/studio-draft.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDraft } from '../studio/draft.js';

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

test('isNewer compara contra la fecha del contenido guardado', () => {
  const draft = createDraft({ storage: memoryStorage(), now: () => 5000 });
  assert.equal(draft.isNewer(4000, 3000), true);
  assert.equal(draft.isNewer(2000, 3000), false);
});

test('si storage lanza, se usa memoria y no se rompe', () => {
  const storage = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); }, removeItem() {} };
  const draft = createDraft({ storage, now: () => 7 });
  draft.save({ i18n: {} });
  assert.deepEqual(draft.load(), { savedAt: 7, changes: { i18n: {} } });
});
```

- [ ] **Step 2: Verificar que falla**

Run: `node --test tests/studio-draft.test.js`
Expected: FAIL con módulo no encontrado.

- [ ] **Step 3: Implementar**

Crea `studio/draft.js`:

```js
export function createDraft({ storage, key = 'dgv-studio-draft-v1', now = () => Date.now() } = {}) {
  let memory = null;
  let timer = 0;

  function readRaw() {
    try {
      const value = storage.getItem(key);
      return value ? JSON.parse(value) : null;
    } catch {
      return memory;
    }
  }

  function writeRaw(value) {
    memory = value;
    try {
      storage.setItem(key, JSON.stringify(value));
    } catch {
      // se queda solo en memoria
    }
  }

  return {
    save(changes, ttlMs = 5000) {
      clearTimeout(timer);
      if (ttlMs <= 0) {
        writeRaw({ savedAt: now(), changes });
        return;
      }
      timer = setTimeout(() => writeRaw({ savedAt: now(), changes }), ttlMs);
    },
    load() {
      const value = readRaw();
      return value && typeof value.savedAt === 'number' && value.changes ? value : null;
    },
    clear() {
      clearTimeout(timer);
      memory = null;
      try {
        storage.removeItem(key);
      } catch {}
    },
    isNewer(draftAt, contentAt) {
      return Number(draftAt) > Number(contentAt ?? 0);
    },
  };
}
```

- [ ] **Step 4: Integrarlo en `studio.js`**

Importa `createDraft`. Tras crear el store:

```js
const draft = createDraft({ storage: localStorage });
const draftBanner = document.querySelector('#draft-banner');
const draftAt = draft.load();
if (draftAt && Object.keys(draftAt.changes ?? {}).length) {
  draftBanner.hidden = false;
  draftBanner.querySelector('[data-action="restore"]').addEventListener('click', () => {
    store.updateMany(Object.keys(draftAt.changes), (state) => Object.assign(state, draftAt.changes));
    draft.clear();
    draftBanner.hidden = true;
    openPanel(currentPanel);
    toast('Borrador recuperado.');
  });
  draftBanner.querySelector('[data-action="discard"]').addEventListener('click', () => {
    draft.clear();
    draftBanner.hidden = true;
  });
}
store.subscribe(() => {
  if (store.dirty()) draft.save(store.changes());
  else draft.clear();
});
```

En `save()`, tras `markSaved()`, añade `draft.clear()`.

En `index.html`, dentro de `.studio` y antes del `<header>`, añade:

```html
<div class="draft-banner" id="draft-banner" hidden>
  Hay un borrador sin guardar.
  <button type="button" data-action="restore">Recuperar borrador</button>
  <button type="button" data-action="discard">Descartar</button>
</div>
```

CSS: estilo compacto con `background: var(--panel-2)`, borde `var(--line)` y botones pequeños.

- [ ] **Step 5: Verificar**

Run: `npm test`. En el navegador: editar un campo, esperar 6 s, recargar → aparece el aviso; **Recuperar** restaura y **Descartar** borra; guardar y recargar → no aparece. Consola limpia. Sin publicar.

## Task 2: Deshacer con nombre e historial

**Files:**
- Modify: `studio/state.js`
- Modify: `tests/studio-state.test.js`
- Modify: `studio/studio.js`, `studio/index.html`, `studio/studio.css`

**Interfaces:**
- Consumes: `createStore` actual.
- Produces: `update(key, mutator, { label } = {})`, `updateMany(keys, mutator, { label } = {})`, `undo()` devuelve la etiqueta del paso revertido o `null`, `history()` devuelve últimas 10 etiquetas con índice.

- [ ] **Step 1: Pruebas que fallan**

Añade a `tests/studio-state.test.js`:

```js
test('update acepta label y undo lo devuelve', () => {
  const store = createStore({ site: { email: 'a' } });
  store.update('site', (site) => { site.email = 'b'; }, { label: 'Cambiar email' });
  assert.equal(store.history().at(-1)?.label, 'Cambiar email');
  assert.equal(store.undo(), 'Cambiar email');
  assert.equal(store.get().site.email, 'a');
});
```

- [ ] **Step 2: Verificar que falla**

Run: `node --test tests/studio-state.test.js`
Expected: FAIL porque `label` se ignora y `undo()` devuelve `undefined`.

- [ ] **Step 3: Implementar en `state.js`**

Sustituye las entradas del historial por objetos `{ snapshot, label }`:

```js
    update(key, mutator, { history = true, label = '' } = {}) {
      if (!TRACKED.has(key)) throw new Error(`Colección no editable: ${key}`);
      const before = snapshot();
      mutator(state[key]);
      if (history) {
        undoStack.push({ snapshot: before, label });
        if (undoStack.length > historyLimit) undoStack.shift();
        redoStack = [];
      }
      dirty.add(key);
      notify();
    },
    updateMany(keys, mutator, { history = true, label = '' } = {}) {
      const editable = keys.filter((key) => TRACKED.has(key));
      const before = snapshot();
      mutator(state);
      if (history) {
        undoStack.push({ snapshot: before, label });
        if (undoStack.length > historyLimit) undoStack.shift();
        redoStack = [];
      }
      editable.forEach((key) => dirty.add(key));
      notify();
    },
    undo() {
      const entry = undoStack.pop();
      if (!entry) return null;
      redoStack.push({ snapshot: snapshot(), label: entry.label });
      state = entry.snapshot;
      syncDirtyFromSaved();
      notify();
      return entry.label;
    },
    redo() {
      const entry = redoStack.pop();
      if (!entry) return null;
      undoStack.push({ snapshot: snapshot(), label: entry.label });
      state = entry.snapshot;
      syncDirtyFromSaved();
      notify();
      return entry.label;
    },
    history() {
      return undoStack.slice(-10).map((entry, index) => ({
        index: undoStack.length - Math.min(10, undoStack.length) + index,
        label: entry.label || 'Cambio',
      }));
    },
```

Ajusta los llamadores de `undo()/redo()` existentes: ignoran el valor devuelto, así que siguen funcionando.

- [ ] **Step 4: Etiquetas en las acciones existentes**

Añade `label` a las operaciones principales (busca `updateMany`/`update` en todos los paneles y usa textos como `'Alt en lote'`, `'Quitar foto'`, `'Crear categoría'`, `'Duplicar servicio'`, `'Traducir con IA'`). Como mínimo, en `work.js`:

```js
      ctx.store.updateMany(['i18n'], (next) => setBulkAlts(next, slugs, text, copy), {
        label: 'Alt en lote',
      });
      ctx.store.updateMany(['works', 'i18n'], (next) => removeGalleryItems(next, slugs), {
        label: 'Quitar fotos',
      });
```

- [ ] **Step 5: UI del historial**

En `studio.js`, `undoLast()` muestra `toast(\`Deshacer: ${label || 'cambio'}\`)`. El botón `#undo` pasa a ser un `<details class="undo-menu">` con `<summary>Deshacer</summary>` y un `<div id="undo-list">` que se rellena en `renderStatus()` con `store.history()`; cada botón llama a `undoUntil(index)` (repite `undo` hasta ese índice). Mantén el atajo Ctrl+Z.

- [ ] **Step 6: Verificar**

Run: `npm test`. En el navegador: Alt en lote → aviso “Deshacer: Alt en lote”; historial muestra esa etiqueta y saltar hacia atrás revierte hasta ahí. Sin guardar.

## Task 3: Validación temprana en campos

**Files:**
- Create: `studio/inline-validation.js`
- Create: `tests/studio-inline-validation.test.js`
- Modify: `studio/fields.js`, `studio/studio.css`

**Interfaces:**
- Produces: `validateField({ value, rule, path }) -> { level: 'warning'|'error'|'ok', message }`.

- [ ] **Step 1: Prueba que falla**

Crea `tests/studio-inline-validation.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateField } from '../studio/inline-validation.js';

test('validateField marca alts vacíos y emails inválidos sin bloquear', () => {
  assert.deepEqual(validateField({ value: '', rule: 'required' }), { level: 'warning', message: 'Falta este texto.' });
  assert.equal(validateField({ value: 'no-es-un-email', rule: 'email' }).level, 'warning');
  assert.equal(validateField({ value: 'a@b.com', rule: 'email' }).level, 'ok');
});
```

- [ ] **Step 2: Verificar que falla**

Run: `node --test tests/studio-inline-validation.test.js`
Expected: FAIL.

- [ ] **Step 3: Implementar**

Crea el módulo con un mapa de reglas (`required`, `email`, `url`, `tel`, `tagCount`) que reutiliza las mismas expresiones de `scripts/studio/validate.mjs`. Nunca lanza; devuelve `ok` para reglas desconocidas.

En `textField`, acepta `rule = ''` y, cuando no esté vacío, añade `<small class="field-warning">` con `validateField(...).message` si el nivel es `warning`. El `onChange` actualiza el mensaje sin tocar el store adicional.

CSS: `.field-warning { color: var(--warn); font-size: 11px; }`.

- [ ] **Step 4: Verificar**

Run: `npm test`. En el navegador: vaciar un alt en la tabla → aviso suave; Guardar sigue funcionando. Sin publicar.

## Task 4: Preflight en segundo plano

**Files:**
- Modify: `studio/studio.js`, `studio/index.html`, `studio/studio.css`

**Interfaces:**
- Consumes: `api.preflight(dirtyKeys)`.

- [ ] **Step 1: Estado en cabecera**

Añade `<span id="preflight-state" class="preflight-state" hidden></span>` en `.bar`, antes de `#deploy-state`.

En `studio.js`:

```js
async function refreshPreflight() {
  try {
    const report = await api.preflight([]);
    const blocking = report.blocking?.length ?? 0;
    const warnings = report.warnings?.length ?? 0;
    const node = document.querySelector('#preflight-state');
    node.hidden = false;
    node.textContent = blocking ? `${blocking} bloqueantes` : warnings ? `${warnings} avisos` : 'Listo para publicar';
    node.dataset.state = blocking ? 'blocking' : warnings ? 'warning' : 'ok';
    return report;
  } catch {
    return null;
  }
}
```

Llámala desde `refreshNetlifyStatus()`, desde `save()` tras `markSaved()`, y al arrancar. Guarda el resultado en `let preflightReport` y haz que `runDeploy()` lo reutilice si existe y no hay cambios nuevos; si no, vuelve a pedirlo.

CSS: `.preflight-state[data-state="ok"] { color: var(--ok); }` etc.

- [ ] **Step 2: Verificar**

Run: `npm test`. En el navegador con `/api/preflight` simulado: la cabecera muestra “3 avisos”; tras Guardar se refresca; **Subir** reutiliza el resultado sin segunda llamada. Sin publicar.

## Task 5: Reintentar subidas fallidas

**Files:**
- Modify: `studio/upload-queue.js`, `studio/upload-panel.js`
- Modify: `tests/studio-upload-queue.test.js`

**Interfaces:**
- Consumes: `enqueue` actual.
- Produces: `retryFailed()` y `clear()` en la cola; botones en el panel.

- [ ] **Step 1: Prueba que falla**

Añade a `tests/studio-upload-queue.test.js`:

```js
test('retryFailed reenvía los ítem fallidos con la misma etiqueta', async () => {
  clear();
  let attempts = 0;
  const job = enqueue({
    label: 'roto.webp', type: 'foto',
    run: async () => { attempts += 1; if (attempts === 1) throw new Error('fallo'); return { ok: attempts }; },
  });
  await assert.rejects(job);
  const retried = retryFailed();
  assert.equal(retried.length, 1);
  assert.equal((await retried[0]).ok, 2);
  assert.equal(getSnapshot().failed, 0);
});
```

- [ ] **Step 2: Verificar que falla**

Run: `node --test tests/studio-upload-queue.test.js`
Expected: FAIL con `retryFailed is not a function`.

- [ ] **Step 3: Implementar**

En `upload-queue.js`, guarda `run` en cada ítem (sin devolverlo en `getSnapshot`) y añade:

```js
export function retryFailed() {
  const failed = items.filter((item) => item.status === 'error');
  items = items.filter((item) => item.status !== 'error');
  notify();
  return failed.map((item) => enqueue({ label: item.label, type: item.type, run: item.run }));
}
```

`getSnapshot()` debe seguir devolviendo copias sin `run`.

En `upload-panel.js`, añade un botón **Reintentar** cuando `snapshot.failed > 0` que llame a `retryFailed()`, y **Limpiar** que llame a `clear()`.

- [ ] **Step 4: Verificar**

Run: `npm test`. En el navegador: forzar un error con `fetch` simulado, pulsar **Reintentar** y comprobar que el contador vuelve a 0 fallidos; **Limpiar** oculta el panel. Sin archivos reales.

## Task 6: Cierre del bloque

**Files:**
- Modify: `studio/index.html` (CSS a `?v=20261117-4`), README, `docs/studio.md`, `docs/deploy-netlify.md`, ledger.

- [ ] **Step 1: Documentar**

Explica borrador recuperable, historial con nombres, avisos en campos, indicador de preflight y reintentos de subida.

- [ ] **Step 2: Verificación final**

Run: `npm test` y `npm run build`. Comprobar los cinco puntos del Review Focus, 1024/1366/1920 sin overflow, consola limpia, estado **Limpio**, sin deploy.
