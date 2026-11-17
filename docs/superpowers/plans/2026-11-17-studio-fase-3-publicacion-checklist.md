# Estudio — Fase 3: publicación, checklist y mini panel de carga — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans` para implementar este plan tarea a tarea. Los pasos usan checkbox (`- [ ]`).

**Goal:** Hacer más segura la publicación con historial de deploys y checklist previo, y dar visibilidad de todas las subidas de medios con un mini panel flotante de progreso.

**Architecture:** Se añaden dos módulos puros (`studio/upload-queue.js`, `scripts/studio/preflight.mjs`) y uno de UI (`studio/upload-panel.js`). La cola se integra envolviendo los cinco métodos de subida de `studio/api.js`, sin tocar los paneles. En el servidor se amplía `netlify.mjs` con historial/restore y se añaden rutas; el cliente sustituye el `confirm()` de **Subir** por un diálogo alimentado por `/api/preflight`.

**Tech Stack:** Node.js 20.19+, módulos ES, Vite en middleware, `node:test`, HTML/CSS/JS sin framework.

**Spec:** `docs/superpowers/specs/2026-11-16-studio-flujo-edicion-publicacion-design.md` (secciones 7.1, 7.2, 7.3 y criterios de fase 3).

**Alcance:** solo **fase 3**. No se ejecuta ningún deploy real ni se consumen créditos de Netlify durante la implementación o las pruebas.

## Global Constraints

- El proyecto **no es un repositorio git**. No hay commits: cada tarea termina guardando archivos en disco y registrándolo en el ledger `docs/superpowers/plans/2026-11-15-studio-contenido-local-ledger.md`.
- No se ejecuta ningún deploy real de Netlify ni se consumen créditos.
- No se añaden dependencias nuevas.
- La suite base está en **109/109**. Cada tarea añade pruebas y la suite debe quedar en verde.
- La UI del estudio está en español.
- **No se modifica `js/` ni `css/` del sitio publicado** ni el diseño visual del sitio.
- Se mantiene ZIP + Netlify Drop; la subida automática sigue siendo opcional.
- El token de Netlify sigue guardado solo en `%LOCALAPPDATA%\DiegotVisuals\studio-netlify.json`, nunca se devuelve al navegador ni entra en el ZIP.
- Restaurar un deploy borra `publishedDigest` y pide confirmación con aviso de crédito.
- El preflight **no ejecuta `npm test` ni builds**: solo validación y comprobaciones locales.
- Los tests no leen ni escriben la configuración real de Netlify: usan `fetchImpl` inyectable y archivos temporales.
- Cada fase sube el `?v=` del enlace CSS de `studio/index.html`. Esta fase usa **`?v=20261117-2`**.
- Las rutas nuevas respetan el guard de origen local existente (`127.0.0.1`, `localhost`, `::1`).

## Review Focus

1. **Subida fallida en medio de un lote:** la cola debe marcar ese ítem como error, seguir con los siguientes y no perder la respuesta de los correctos. Lo cubre Task 1.
2. **Cinco métodos de subida distintos:** todos deben pasar por la cola con etiqueta y tipo, y devolver exactamente lo que devolvían antes (`{entry}`, `{reel}`, `{version}`, etc.). Lo cubre Task 2 con verificación manual y revisión de call sites.
3. **Historial con token inválido o sin token:** debe dar error claro, no devolver el token y no tocar el estado local si falla el restore. Lo cubre Task 3.
4. **Preflight con contenido inválido o créditos agotados:** los bloqueantes deshabilitan **Publicar ahora**; solo con avisos el botón dice **Publicar con avisos**. Lo cubre Task 6 y Task 8.
5. **Diálogo de publicación cancelado:** no debe llamarse a `api.netlifyDeploy()` ni cambiar el estado de publicación. Lo cubre Task 8 con verificación manual sin publicar.

---

## Task 1: Cola de subidas pura

**Files:**
- Create: `studio/upload-queue.js`
- Create: `tests/studio-upload-queue.test.js`

**Interfaces:**
- Produces: `enqueue({ label, type, run }) -> Promise`, `getSnapshot() -> { items, total, completed, pending, failed, active }`, `subscribe(listener) -> unsubscribe`, `clear()`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crea `tests/studio-upload-queue.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { enqueue, getSnapshot, subscribe, clear } from '../studio/upload-queue.js';

test('enqueue procesa en orden y actualiza los contadores', async () => {
  clear();
  const order = [];
  const first = enqueue({
    label: 'a.webp', type: 'foto',
    run: async () => { order.push('start-a'); return { entry: { slug: 'a' } }; },
  });
  const second = enqueue({
    label: 'b.webp', type: 'foto',
    run: async () => { order.push('start-b'); return { entry: { slug: 'b' } }; },
  });
  assert.deepEqual(getSnapshot().total, 2);
  assert.deepEqual(getSnapshot().pending, 2);
  assert.deepEqual((await first).entry.slug, 'a');
  assert.deepEqual((await second).entry.slug, 'b');
  assert.deepEqual(order, ['start-a', 'start-b']);
  const snapshot = getSnapshot();
  assert.equal(snapshot.completed, 2);
  assert.equal(snapshot.pending, 0);
  assert.equal(snapshot.failed, 0);
});

test('un error no bloquea los siguientes ni altera las respuestas correctas', async () => {
  clear();
  const failing = enqueue({
    label: 'mal.txt', type: 'foto',
    run: async () => { throw new Error('Formato no admitido.'); },
  });
  const ok = enqueue({
    label: 'bien.webp', type: 'foto',
    run: async () => ({ entry: { slug: 'bien' } }),
  });
  await assert.rejects(failing, /Formato no admitido/);
  assert.equal((await ok).entry.slug, 'bien');
  assert.equal(getSnapshot().failed, 1);
  assert.equal(getSnapshot().completed, 1);
  assert.equal(getSnapshot().items.find((item) => item.label === 'mal.txt').status, 'error');
});

test('subscribe notifica cambios y getSnapshot devuelve copias', async () => {
  clear();
  const seen = [];
  const unsubscribe = subscribe((snapshot) => seen.push(snapshot.completed));
  await enqueue({ label: 'x.webp', type: 'foto', run: async () => 1 });
  unsubscribe();
  const snapshot = getSnapshot();
  snapshot.items[0].label = 'modificado';
  assert.notEqual(getSnapshot().items[0].label, 'modificado');
  assert.ok(seen.includes(1));
});
```

- [ ] **Step 2: Verificar que falla**

Run: `node --test tests/studio-upload-queue.test.js`
Expected: FAIL con módulo no encontrado.

- [ ] **Step 3: Implementar la cola**

Crea `studio/upload-queue.js`:

```js
let items = [];
let chain = Promise.resolve();
const listeners = new Set();

function snapshot() {
  return {
    items: items.map((item) => ({ ...item })),
    total: items.length,
    completed: items.filter((item) => item.status === 'done').length,
    pending: items.filter((item) => item.status === 'queued' || item.status === 'uploading').length,
    failed: items.filter((item) => item.status === 'error').length,
    active: items.find((item) => item.status === 'uploading')?.id ?? null,
  };
}

function notify() {
  const value = snapshot();
  listeners.forEach((listener) => listener(value));
}

export function enqueue({ label, type, run }) {
  const item = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    label,
    type,
    status: 'queued',
    error: null,
  };
  items.push(item);
  notify();
  const job = chain.then(async () => {
    item.status = 'uploading';
    notify();
    try {
      const result = await run();
      item.status = 'done';
      notify();
      return result;
    } catch (error) {
      item.status = 'error';
      item.error = error.message;
      notify();
      throw error;
    }
  });
  chain = job.catch(() => {});
  return job;
}

export function getSnapshot() {
  return snapshot();
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function clear() {
  items = [];
  notify();
}
```

- [ ] **Step 4: Verificar**

Run: `node --test tests/studio-upload-queue.test.js` y luego `npm test`.
Expected: PASS, suite en verde.

## Task 2: Integrar la cola en `api.js` y mini panel flotante

**Files:**
- Modify: `studio/api.js`
- Create: `studio/upload-panel.js`
- Modify: `studio/studio.js`
- Modify: `studio/index.html`
- Modify: `studio/studio.css`

**Interfaces:**
- Consumes: `enqueue`, `subscribe`, `getSnapshot` de Task 1.
- Produces: `mountUploadPanel()` — monta el observador del DOM una sola vez.

- [ ] **Step 1: Envolver los cinco métodos de subida**

En `studio/api.js`, importa `enqueue` desde `./upload-queue.js` y añade un helper local:

```js
import { enqueue } from './upload-queue.js';

const upload = (type, label, run) => enqueue({ label, type, run });
```

Sustituye los cinco métodos por versiones que delegan en `upload`, sin cambiar la petición ni el valor devuelto:

```js
  uploadImage(file) {
    return upload('foto', file.name, () =>
      request('/api/upload?kind=image', {
        method: 'POST',
        headers: { 'x-filename': encodeURIComponent(file.name) },
        body: file,
      })
    );
  },
  uploadVideo(file) {
    return upload('video', file.name, () =>
      request('/api/upload?kind=video', { method: 'POST', headers: { 'x-filename': encodeURIComponent(file.name) }, body: file })
    );
  },
  uploadPortrait(file) {
    return upload('retrato', file.name, () =>
      request('/api/portrait', { method: 'POST', headers: { 'x-filename': encodeURIComponent(file.name) }, body: file })
    );
  },
  uploadCv(file, lang) {
    return upload('cv', `${file.name} (${lang.toUpperCase()})`, () =>
      request(`/api/upload?kind=cv&lang=${lang}`, { method: 'POST', headers: { 'x-filename': encodeURIComponent(file.name) }, body: file })
    );
  },
  uploadHeroReveal(file) {
    return upload('hero', file.name, () =>
      request('/api/hero-reveal', { method: 'POST', headers: { 'x-filename': encodeURIComponent(file.name) }, body: file })
    );
  },
```

No toques `heroRevealFromLibrary`: la spec solo incluye los cinco métodos de archivo.

- [ ] **Step 2: Crear el panel flotante**

Crea `studio/upload-panel.js`:

```js
import { subscribe, getSnapshot } from './upload-queue.js';

const TYPE_LABEL = {
  foto: 'Foto',
  video: 'Vídeo',
  retrato: 'Retrato',
  cv: 'CV',
  hero: 'Hero',
};

export function mountUploadPanel() {
  let host = document.querySelector('#upload-panel');
  if (!host) {
    host = document.createElement('div');
    host.id = 'upload-panel';
    document.body.append(host);
  }
  let hideTimer = 0;

  function render(snapshot) {
    clearTimeout(hideTimer);
    if (!snapshot.total) {
      host.hidden = true;
      host.innerHTML = '';
      return;
    }
    host.hidden = false;
    const finished = snapshot.pending === 0;
    if (finished && !snapshot.failed) {
      hideTimer = setTimeout(() => {
        host.hidden = true;
      }, 2500);
    }

    host.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'upload-panel__head';
    const title = document.createElement('strong');
    title.textContent = snapshot.failed ? 'Subidas con errores' : 'Subiendo archivos';
    const counts = document.createElement('span');
    counts.textContent = `Total ${snapshot.total} · Hechas ${snapshot.completed} · Pendientes ${snapshot.pending}`;
    head.append(title, counts);

    const bar = document.createElement('div');
    bar.className = 'upload-panel__bar';
    const fill = document.createElement('span');
    fill.style.width = `${Math.round((snapshot.completed / snapshot.total) * 100)}%`;
    bar.append(fill);

    const list = document.createElement('div');
    list.className = 'upload-panel__list';
    snapshot.items.slice(-5).forEach((item) => {
      const row = document.createElement('div');
      row.className = `upload-panel__item is-${item.status}`;
      const label = document.createElement('span');
      label.textContent = `${TYPE_LABEL[item.type] ?? item.type} · ${item.label}`;
      const state = document.createElement('small');
      state.textContent = item.status === 'done' ? 'hecho'
        : item.status === 'error' ? (item.error ?? 'error')
        : item.status === 'uploading' ? 'subiendo…' : 'en cola';
      row.append(label, state);
      list.append(row);
    });

    host.append(head, bar, list);
  }

  subscribe(render);
  render(getSnapshot());
}
```

- [ ] **Step 3: Montarlo una vez y estilarlo**

En `studio/index.html`, junto a `#toast`, añade `<div id="upload-panel" hidden></div>`. En `studio.js`, importa `mountUploadPanel` desde `./upload-panel.js` y llámala una vez antes de `openPanel(ui.panel())` al final del archivo.

En `studio/studio.css`:

```css
#upload-panel {
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: 29;
  width: 300px;
  padding: 12px 14px;
  border: 1px solid rgba(199, 215, 217, 0.35);
  border-radius: 10px;
  background: #1a2426;
  color: var(--text);
  box-shadow: var(--shadow);
}
#upload-panel[hidden] { display: none; }
.upload-panel__head { display: flex; flex-direction: column; gap: 2px; }
.upload-panel__head span { color: var(--muted); font-size: 11px; }
.upload-panel__bar { height: 5px; margin: 9px 0; border-radius: 99px; background: #0e1416; overflow: hidden; }
.upload-panel__bar span { display: block; height: 100%; background: var(--accent); transition: width 0.2s ease; }
.upload-panel__list { display: grid; gap: 3px; max-height: 120px; overflow: auto; }
.upload-panel__item { display: flex; justify-content: space-between; gap: 8px; font-size: 11px; }
.upload-panel__item small { color: var(--muted); text-align: right; }
.upload-panel__item.is-error small { color: var(--danger); }
```

- [ ] **Step 4: Verificar**

Run: `npm test`. Luego, en el navegador: Trabajo → seleccionar tres archivos JPG/PNG/WebP y comprobar que aparece el panel con `Total 3`, que `Hechas` llega a 3 y que se oculta solo; repetir con un archivo `.txt` entremezclado para ver el error sin que se detenga la cola. Comprobar también una subida de reel y una de retrato. No guardar contenido.

## Task 3: Historial y restauración en `netlify.mjs`

**Files:**
- Modify: `scripts/studio/netlify.mjs`
- Modify: `tests/studio-netlify.test.js`

**Interfaces:**
- Produces: `listNetlifyDeploys({ file, fetchImpl }) -> { deploys: [...] }`
- Produces: `restoreNetlifyDeploy({ file, fetchImpl, deployId, now }) -> { deploy, status }`

- [ ] **Step 1: Escribir las pruebas que fallan**

Añade a `tests/studio-netlify.test.js` (reutiliza `response()`, `configPath()`, `siteResponse()` y el patrón de `fetchImpl`):

```js
test('listNetlifyDeploys devuelve sólo datos públicos del historial', async () => {
  const file = configPath();
  await connectNetlify({ token: 'token-de-prueba', file, fetchImpl: async () => response(200, siteResponse()) });
  const deploys = [
    { id: 'd2', state: 'ready', created_at: now.toISOString(), deploy_url: 'https://d2.netlify.app', context: 'production' },
    { id: 'd1', state: 'error', created_at: now.toISOString(), url: 'https://d1.netlify.app' },
  ];
  const history = await listNetlifyDeploys({
    file,
    fetchImpl: async () => response(200, deploys),
  });
  assert.deepEqual(history.deploys.map((item) => item.id), ['d2', 'd1']);
  assert.equal(history.deploys[0].state, 'ready');
  assert.ok(!JSON.stringify(history).includes('token-de-prueba'));
});

test('restoreNetlifyDeploy actualiza lastDeploy y borra publishedDigest', async () => {
  const file = configPath();
  await connectNetlify({ token: 'token-de-prueba', file, fetchImpl: async () => response(200, siteResponse()) });
  const result = await restoreNetlifyDeploy({
    file, deployId: 'deploy-antiguo', now,
    fetchImpl: async (url) =>
      url.endsWith('/restore')
        ? response(200, { id: 'restore-1', state: 'ready' })
        : response(200, { id: 'restore-1', state: 'ready' }),
  });
  assert.equal(result.deploy.id, 'restore-1');
  assert.equal(result.status.outdated, null);
  const saved = JSON.parse(await readFile(file, 'utf8'));
  assert.equal(saved.lastDeploy.id, 'restore-1');
  assert.equal(saved.publishedDigest, null);
  assert.equal(saved.publishedAt, null);
});
```

- [ ] **Step 2: Verificar que falla**

Run: `node --test tests/studio-netlify.test.js`
Expected: FAIL con funciones no exportadas.

- [ ] **Step 3: Implementar en `netlify.mjs`**

Añade antes de `deployToNetlify`, reutilizando `apiFetch`, `readConfig`, `writeConfig`, `getNetlifyStatus` y `getDeploy`:

```js
export async function listNetlifyDeploys({ file = configFile(), fetchImpl = fetch } = {}) {
  const config = await readConfig(file);
  if (!config.token || !config.site?.id) {
    const error = new Error('Configura el token de Netlify en Ajustes.');
    error.status = 400;
    throw error;
  }
  const response = await apiFetch({
    fetchImpl,
    token: config.token,
    path: `/sites/${encodeURIComponent(config.site.id)}/deploys?per_page=10`,
  });
  const data = await response.json();
  const list = Array.isArray(data) ? data : data?.deploys ?? [];
  return {
    deploys: list.map((deploy) => ({
      id: deploy.id,
      state: deploy.state ?? 'unknown',
      createdAt: deploy.created_at ?? null,
      context: deploy.context ?? deploy.deploy_context ?? 'production',
      url: deploy.deploy_url ?? deploy.url ?? null,
    })),
  };
}

export async function restoreNetlifyDeploy({
  file = configFile(),
  fetchImpl = fetch,
  deployId,
  now = new Date(),
} = {}) {
  if (typeof deployId !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(deployId)) {
    const error = new Error('Id de deploy inválido.');
    error.status = 400;
    throw error;
  }
  const config = await readConfig(file);
  if (!config.token || !config.site?.id) {
    const error = new Error('Configura el token de Netlify en Ajustes.');
    error.status = 400;
    throw error;
  }
  const response = await apiFetch({
    fetchImpl,
    token: config.token,
    method: 'POST',
    path: `/sites/${encodeURIComponent(config.site.id)}/deploys/${encodeURIComponent(deployId)}/restore`,
  });
  const created = await response.json().catch(() => ({}));
  let deploy = created?.id ? created : { id: deployId, state: 'ready' };
  const deadline = Date.now() + 10 * 60 * 1000;
  while (created?.id && deploy.state !== 'ready' && deploy.state !== 'error') {
    if (Date.now() > deadline) throw new Error('Netlify tardó demasiado en restaurar el deploy.');
    await new Promise((resolve) => setTimeout(resolve, 2000));
    deploy = await getDeploy({
      fetchImpl,
      token: config.token,
      siteId: config.site.id,
      deployId: created.id,
    });
  }
  if (deploy.state === 'error') {
    throw new Error(deploy.error_message || 'Netlify marcó la restauración como error.');
  }
  const nextConfig = {
    ...config,
    publishedDigest: null,
    publishedAt: null,
    lastDeploy: { id: deploy.id ?? deployId, at: now.toISOString(), url: config.site.url },
  };
  await writeConfig(file, nextConfig);
  return {
    deploy: { id: deploy.id ?? deployId, state: deploy.state ?? 'ready' },
    status: await getNetlifyStatus({ file, fetchImpl, now }),
  };
}
```

Añade `readFile` a los imports de `node:fs/promises` del test si aún no está. `outdated` debe ser `null` siempre tras restore porque no hay digest publicado.

- [ ] **Step 4: Verificar**

Run: `npm test`
Expected: PASS. Sin llamadas reales a Netlify.

## Task 4: Rutas del servidor y métodos de la API

**Files:**
- Modify: `scripts/studio/server.mjs`
- Modify: `studio/api.js`
- Modify: `tests/studio-server.test.js`

**Interfaces:**
- Consumes: `listNetlifyDeploys`, `restoreNetlifyDeploy` de Task 3.
- Produces: `GET /api/netlify/deploys`, `POST /api/netlify/restore`, `POST /api/preflight` (esta última se implementa en Task 6).
- Produces: `api.netlifyDeploys()`, `api.netlifyRestore(deployId)`, `api.preflight(dirtyKeys)`.

- [ ] **Step 1: Inyectar configuración y fetch de Netlify en el servidor**

En `startStudioServer({ ..., deps = {} })`, añade:

```js
  const netlifyFetch = deps.netlifyFetch ?? fetch;
  const netlifyFile = deps.netlifyFile;
```

Pasa `{ fetchImpl: netlifyFetch, ...(netlifyFile ? { file: netlifyFile } : {}) }` a `getNetlifyStatus`, `listNetlifyDeploys` y `restoreNetlifyDeploy`. Las rutas existentes conservan su comportamiento por defecto (sin `file`, usan `configFile()`).

- [ ] **Step 2: Añadir las dos rutas**

Antes del `send(res, 404, …)` de `server.mjs`:

```js
  if (url.pathname === '/api/netlify/deploys' && req.method === 'GET') {
    return send(res, 200, await listNetlifyDeploys(netlifyDeps));
  }

  if (url.pathname === '/api/netlify/restore' && req.method === 'POST') {
    const body = await readJsonBody(req);
    if (typeof body.deployId !== 'string' || !body.deployId) {
      return send(res, 400, { error: 'Falta el id del deploy.' });
    }
    return send(res, 200, await restoreNetlifyDeploy({ ...netlifyDeps, deployId: body.deployId }));
  }
```

donde `netlifyDeps` es el objeto construido en Step 1. Importa las dos funciones desde `./netlify.mjs`.

- [ ] **Step 3: Añadir los métodos al cliente**

En `studio/api.js`, junto a los métodos Netlify existentes:

```js
  netlifyDeploys() {
    return request('/api/netlify/deploys');
  },
  netlifyRestore(deployId) {
    return request('/api/netlify/restore', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ deployId }),
    });
  },
  preflight(dirtyKeys = []) {
    return request('/api/preflight', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ dirtyKeys }),
    });
  },
```

- [ ] **Step 4: Probar las rutas sin tocar la config real**

En `tests/studio-server.test.js`, añade un test que arranque `startStudioServer` con `deps: { netlifyFile: join(root, 'netlify.json'), netlifyFetch: async () => response(200, []) }` y compruebe:

```js
    const history = await fetch(`${base}/api/netlify/deploys`);
    assert.equal(history.status, 200);
    assert.deepEqual((await history.json()).deploys, []);

    const restore = await fetch(`${base}/api/netlify/restore`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ deployId: '' }),
    });
    assert.equal(restore.status, 400);
```

Define un `response()` local igual al de `tests/studio-netlify.test.js`. No escribas ningún token real.

- [ ] **Step 5: Verificar**

Run: `npm test`
Expected: PASS, sin acceso a la configuración real.

## Task 5: Historial en el panel Ajustes

**Files:**
- Modify: `studio/panels/settings.js`

**Interfaces:**
- Consumes: `ctx.api.netlifyDeploys()` y `ctx.api.netlifyRestore()` de Task 4.

- [ ] **Step 1: Bloque de historial**

Tras `netlifyBox.append(netlifyHint)` y antes de `box.append(netlifyBox)`, añade:

```js
      if (netlify.configured) {
        const history = document.createElement('fieldset');
        history.className = 'field';
        const legend = document.createElement('legend');
        legend.textContent = 'Historial de subidas';
        const load = document.createElement('button');
        load.type = 'button';
        load.textContent = 'Cargar historial';
        const table = document.createElement('div');
        table.className = 'coverage';
        history.append(legend, load, table);

        load.addEventListener('click', async () => {
          load.disabled = true;
          try {
            const { deploys } = await ctx.api.netlifyDeploys();
            table.innerHTML = '';
            deploys.forEach((deploy) => {
              const row = document.createElement('div');
              row.className = 'coverage__row';
              const detail = document.createElement('span');
              detail.textContent = `${new Date(deploy.createdAt ?? Date.now()).toLocaleString()} · ${
                deploy.state
              } · ${deploy.context}`;
              row.append(detail);
              if (deploy.url) {
                const link = document.createElement('a');
                link.href = deploy.url;
                link.target = '_blank';
                link.rel = 'noopener';
                link.textContent = 'Ver';
                row.append(link);
              }
              if (deploy.state === 'ready') {
                const restore = document.createElement('button');
                restore.type = 'button';
                restore.textContent = 'Restaurar';
                restore.addEventListener('click', async () => {
                  if (
                    !confirm(
                      'Esto publicará una versión anterior y puede consumir crédito. ¿Continuar?'
                    )
                  ) {
                    return;
                  }
                  try {
                    await ctx.api.netlifyRestore(deploy.id);
                    ctx.toast('Deploy anterior publicado.');
                    await ctx.refreshNetlifyStatus();
                    await render();
                  } catch (error) {
                    ctx.toast(error.message);
                  }
                });
                row.append(restore);
              }
              table.append(row);
            });
            if (!deploys.length) table.textContent = 'No hay subidas recientes.';
          } catch (error) {
            ctx.toast(error.message);
          } finally {
            load.disabled = false;
          }
        });
        netlifyBox.append(history);
      }
```

Usa `textContent` para datos de Netlify. Si `.coverage__row` no existe como clase, añade en CSS una regla simple `display:flex; gap:10px; align-items:center;`.

- [ ] **Step 2: Verificar**

Run: `npm test`. En el navegador, Ajustes con token configurado: pulsar **Cargar historial** debe mostrar filas o “No hay subidas recientes” sin errores de consola. No pulsar **Restaurar** (publicaría y consume crédito).

## Task 6: Preflight puro

**Files:**
- Create: `scripts/studio/preflight.mjs`
- Create: `tests/studio-preflight.test.js`

**Interfaces:**
- Produces: `buildPreflight({ content, library, status = {}, dirtyKeys = [] }) -> { blocking, warnings, info }` con checks `{ id, label, detail, count }`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crea `tests/studio-preflight.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPreflight } from '../scripts/studio/preflight.mjs';

const base = () => ({
  content: {
    manifest: { schemaVersion: 1 },
    site: {
      name: 'Diego', initials: 'DV', city: 'Madrid', email: 'a@b.com',
      phoneLabel: 'Tel', phoneHref: 'tel:+34123456789', whatsapp: 'https://wa.me/34',
      whatsappLabel: 'WhatsApp', instagram: 'https://instagram.com/x', instagramLabel: 'Instagram',
      cv: { es: '/cv/es.pdf', en: '/cv/en.pdf', pt: '/cv/pt.pdf' },
      stats: [
        { id: 'experience', value: 5, suffix: '+' },
        { id: 'projects', value: 20, suffix: '+' },
        { id: 'clients', value: 10, suffix: '+' },
      ],
    },
    works: { categories: [{ id: 'todo' }], items: [] },
    i18n: { es: { a: 'Texto de ejemplo suficientemente largo' }, en: { a: 'Example text' }, pt: { a: 'Texto exemplo' } },
  },
  library: { images: [] },
  status: { configured: true, remaining: 5, limit: 20 },
  dirtyKeys: [],
});

test('buildPreflight bloquea cambios sin guardar, errores, falta de token y créditos', () => {
  const input = base();
  input.dirtyKeys = ['works'];
  let result = buildPreflight(input);
  assert.ok(result.blocking.some((item) => item.id === 'unsaved'));

  const noToken = base();
  noToken.status = { configured: false, remaining: 5, limit: 20 };
  result = buildPreflight(noToken);
  assert.ok(result.blocking.some((item) => item.id === 'no-token'));

  const noCredits = base();
  noCredits.status = { configured: true, remaining: 0, limit: 20 };
  result = buildPreflight(noCredits);
  assert.ok(result.blocking.some((item) => item.id === 'no-credits'));
  assert.equal(result.blocking.some((item) => item.id === 'no-token'), false);
});

test('buildPreflight avisa de traducciones y alts sin bloquear', () => {
  const input = base();
  input.content.i18n.en.a = input.content.i18n.es.a;
  const result = buildPreflight(input);
  assert.equal(result.blocking.length, 0);
  assert.ok(result.warnings.some((item) => item.id === 'translations'));
  assert.ok(result.info.some((item) => item.id === 'credits'));
});
```

- [ ] **Step 2: Verificar que falla**

Run: `node --test tests/studio-preflight.test.js`
Expected: FAIL con módulo no encontrado.

- [ ] **Step 3: Implementar**

Crea `scripts/studio/preflight.mjs`:

```js
import { validateContent } from './validate.mjs';

const check = (id, label, count, detail = '') => ({ id, label, count, detail });

export function buildPreflight({ content, library, status = {}, dirtyKeys = [] }) {
  const { errors, warnings } = validateContent({ content, library });
  const blocking = [];
  const notices = [];
  const info = [];

  if (dirtyKeys.length) {
    blocking.push(check('unsaved', 'Cambios sin guardar', dirtyKeys.length, dirtyKeys.join(', ')));
  }
  if (errors.length) {
    blocking.push(check('validation', 'Errores de validación', errors.length));
  }
  if (!status.configured) {
    blocking.push(check('no-token', 'Token de Netlify no configurado', 1));
  }
  if (status.configured && Number(status.remaining ?? 0) <= 0) {
    blocking.push(check('no-credits', 'Sin subidas estimadas este mes', 0));
  }

  const pendingTranslations = warnings.filter(
    (item) => item.path.startsWith('i18n.') || /Alt pendiente/.test(item.message)
  ).length;
  if (pendingTranslations) {
    notices.push(check('translations', 'Traducciones pendientes', pendingTranslations));
  }
  const missingAlts = errors.filter((item) => item.path.startsWith('i18n.es.worksAlts.')).length;
  if (missingAlts) {
    notices.push(check('missing-alts', 'Fotos sin alt en español', missingAlts));
  }
  const large = warnings.find((item) => item.path === 'library');
  if (large) {
    const count = Number(large.message.match(/(\d+) originales/)?.[1] ?? 0);
    notices.push(check('large-originals', 'Originales que superan 8 MB', count));
  }
  const identical = warnings.filter((item) => item.message === 'Idéntico al español.').length;
  if (identical) {
    notices.push(check('same-as-es', 'Textos idénticos al español', identical));
  }
  info.push(
    check('credits', 'Subidas estimadas este mes', Number(status.remaining ?? 0), `de ${status.limit ?? 20}`)
  );
  if (status.lastDeploy?.at) {
    info.push(check('last-deploy', 'Última subida registrada', 1, status.lastDeploy.at));
  }

  return { blocking, warnings: notices, info };
}
```

Nota: `validateContent` necesita `fileExists` para CV/variantes, pero con el valor por defecto `() => true` no falla. Los tests usan fixtures mínimas.

- [ ] **Step 4: Verificar**

Run: `npm test`
Expected: PASS.

## Task 7: Ruta `/api/preflight`

**Files:**
- Modify: `scripts/studio/server.mjs`
- Modify: `tests/studio-server.test.js`

**Interfaces:**
- Consumes: `buildPreflight` de Task 6.

- [ ] **Step 1: Añadir la ruta**

En `server.mjs`, importa `buildPreflight` y añade antes del 404:

```js
  if (url.pathname === '/api/preflight' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const dirtyKeys = Array.isArray(body.dirtyKeys)
      ? body.dirtyKeys.filter((key) => typeof key === 'string')
      : [];
    const { content, library } = await readContent(root);
    const status = await getNetlifyStatus({ root, ...netlifyDeps });
    return send(res, 200, buildPreflight({ content, library, status, dirtyKeys }));
  }
```

- [ ] **Step 2: Probar la ruta**

Añade en `tests/studio-server.test.js`, con el mismo servidor efímero y `deps.netlifyFile`/`deps.netlifyFetch` del Task 4:

```js
    const preflight = await fetch(`${base}/api/preflight`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ dirtyKeys: ['works'] }),
    });
    assert.equal(preflight.status, 200);
    const report = await preflight.json();
    assert.ok(report.blocking.some((item) => item.id === 'unsaved'));
    assert.ok(Array.isArray(report.warnings));
    assert.ok(Array.isArray(report.info));
```

- [ ] **Step 3: Verificar**

Run: `npm test`
Expected: PASS, sin ejecutar tests anidados ni builds desde el servidor.

## Task 8: Diálogo “Antes de publicar”

**Files:**
- Modify: `studio/studio.js`
- Modify: `studio/studio.css`

**Interfaces:**
- Consumes: `api.preflight(dirtyKeys)` de Task 4 y `showDeploy` existente.

- [ ] **Step 1: Extraer la publicación**

En `runDeploy()`, conserva las tres comprobaciones rápidas existentes (dirty/token/créditos) pero sustituye el `confirm()` por:

```js
    let report;
    try {
      report = await api.preflight(store.dirtyKeys());
    } catch (error) {
      toast(`No se pudo revisar antes de publicar: ${error.message}`);
      return;
    }
    showPreflight(report, () => publishNow());
```

Mueve el resto del cuerpo (disabled, toast, `api.netlifyDeploy()`, `showDeploy`, catch/finally) a una función nueva `async function publishNow() { ... }` sin el `confirm` ni las tres comprobaciones iniciales.

- [ ] **Step 2: Crear el diálogo**

Añade en `studio.js`, junto a `showDeploy`:

```js
function showPreflight(report, onPublish) {
  const dialog = document.createElement('dialog');
  dialog.className = 'preflight-dialog';
  dialog.innerHTML = '<h3>Antes de publicar</h3><div id="preflight-body"></div><menu></menu>';
  document.body.append(dialog);
  const body = dialog.querySelector('#preflight-body');
  const menu = dialog.querySelector('menu');

  const groups = [
    ['Bloqueantes', report.blocking, 'blocking'],
    ['Avisos', report.warnings, 'warnings'],
    ['Información', report.info, 'info'],
  ];
  groups.forEach(([title, checks, kind]) => {
    if (!checks?.length) return;
    const h4 = document.createElement('h4');
    h4.textContent = `${title} (${checks.length})`;
    body.append(h4);
    checks.forEach((item) => {
      const p = document.createElement('p');
      p.className = kind === 'blocking' ? 'warn' : 'hint';
      p.textContent = `${item.label}${item.count ? ` · ${item.count}` : ''}${
        item.detail ? ` · ${item.detail}` : ''
      }`;
      body.append(p);
    });
  });
  if (!report.blocking?.length) {
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'primary';
    ok.textContent = report.warnings?.length ? 'Publicar con avisos' : 'Publicar ahora';
    ok.addEventListener('click', () => {
      dialog.close();
      onPublish();
    });
    menu.append(ok);
  }
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.value = 'cancel';
  cancel.textContent = 'Cancelar';
  cancel.addEventListener('click', () => dialog.close());
  menu.append(cancel);
  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
}
```

- [ ] **Step 3: Estilos y versión CSS**

En `studio/studio.css`:

```css
.preflight-dialog h4 { margin: 14px 0 4px; }
.preflight-dialog p { margin: 2px 0; }
```

En `studio/index.html`, sube el CSS a `?v=20261117-2`.

- [ ] **Step 4: Verificar**

Run: `npm test`. En el navegador, con token configurado: pulsar **Subir** debe abrir el diálogo con bloqueantes/avisos; pulsar **Cancelar** no debe llamar a la API de deploy (comprobar que el indicador de publicación no cambia y que no hay toast “Publicado”). Si no hay token, el flujo sigue avisando y abriendo Ajustes como hoy. **No publicar.**

## Task 9: Cierre de fase — documentación y verificación

**Files:**
- Modify: `README.md`
- Modify: `docs/studio.md`
- Modify: `docs/deploy-netlify.md`
- Modify: ledger

- [ ] **Step 1: Documentar**

- `docs/studio.md`: secciones **Historial de subidas** (cargar, restaurar con aviso de crédito, digest borrado), **Antes de publicar** (bloqueantes/avisos) y **Mini panel de carga** (totales, error aislado, ocultado automático).
- `docs/deploy-netlify.md`: historial, restauración y checklist; recordar que restaurar consume crédito.
- `README.md`: frase que nombre historial, checklist y cola de subidas.
- Ledger: entrada `Fase 3 (aprobada)` con módulos, suites y verificación.

- [ ] **Step 2: Verificación completa**

Run: `npm test` y `npm run build`.
Expected: suite verde y build correcto. En el navegador:

1. Mini panel con varias fotos, un reel, retrato y una subida fallida simulada.
2. Ajustes → Cargar historial sin publicar; **Restaurar** solo inspeccionado, nunca pulsado.
3. Subir → diálogo de preflight; cancelar y comprobar que no hay deploy.
4. 1024/1366/1920 sin overflow, consola limpia, estado **Limpio**.

- [ ] **Step 3: Cerrar sin publicar**

Confirmar que no se ha pulsado **Publicar ahora**, que no hay ZIP nuevo y que no se consumieron créditos. Solo se regenera `dist/` local con el build.
