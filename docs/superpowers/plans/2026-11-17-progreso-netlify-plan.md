# Estudio — Panel de progreso real de Netlify — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans`. Pasos con checkbox (`- [ ]`).

**Goal:** Mostrar durante el deploy a Netlify las fases reales, con barra, animaciones de carga/éxito/error y mensajes informativos, sin bloquear la UI.

**Architecture:** `deploy-job.mjs` guarda trabajos en memoria y ejecuta build + deploy emitiendo fases. El servidor expone `/start` y `/status` **fuera de la cola serializada**. El cliente hace polling y dibuja el panel flotante.

**Tech Stack:** Node.js 20.19+, módulos ES, `node:test`, HTML/CSS/JS sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-11-17-estudio-preview-vivo-progreso-git-design.md` (bloque B).

## Global Constraints

- Registro en el ledger `docs/superpowers/plans/2026-11-15-studio-contenido-local-ledger.md`.
- Sin deploy real ni gasto en pruebas; `fetchImpl` y `publish` inyectables.
- Suite base **150/150**; cada tarea la deja en verde.
- El checklist “Antes de publicar” y la confirmación siguen siendo obligatorios.
- CSS con caché-busting: este bloque usa `?v=20261117-11`.

## Review Focus

1. Sondeo durante el deploy → debe responder aunque el worker esté ocupado.
2. Error en cualquier fase → panel en error, sin marcar `done`.
3. Doble clic en Publicar → no debe crear dos trabajos.
4. Recargar la página durante el deploy → el panel se cierra sin romper nada.
5. `publish()` o `deployToNetlify()` simulados → fases en orden y progreso monótono.

---

## Task 1: Trabajo de deploy con fases

**Files:** `scripts/studio/deploy-job.mjs`, `tests/studio-deploy-job.test.js`

**Interfaces:**
- Produces: `createJob()`, `runDeployJob({ id, root, publishImpl, deployImpl, onPhase })`, `getJob(id)`.

- [ ] **Step 1: Prueba que falla**

```js
test('runDeployJob emite fases y termina en done', async () => {
  const { createJob, runDeployJob, getJob } = await import('../scripts/studio/deploy-job.mjs');
  const { id } = createJob();
  const phases = [];
  await runDeployJob({
    id,
    root: process.cwd(),
    publishImpl: async () => ({ zipPath: 'x.zip' }),
    deployImpl: async ({ onPhase }) => {
      onPhase('subiendo', 60, 'Subiendo archivos');
      return { deploy: { id: 'd1' }, status: { remaining: 19 } };
    },
    onPhase: (phase) => phases.push(phase),
  });
  assert.deepEqual(phases.slice(0, 3), ['build', 'preparando', 'subiendo']);
  assert.equal(getJob(id).done, true);
  assert.equal(getJob(id).phase, 'listo');
});

test('un error deja el trabajo en error y no done', async () => {
  const { createJob, runDeployJob, getJob } = await import('../scripts/studio/deploy-job.mjs');
  const { id } = createJob();
  await assert.rejects(
    runDeployJob({
      id,
      root: process.cwd(),
      publishImpl: async () => { throw new Error('build roto'); },
      deployImpl: async () => ({}),
      onPhase() {},
    }),
    /build roto/
  );
  assert.equal(getJob(id).error, 'build roto');
  assert.equal(getJob(id).done, false);
});
```

- [ ] **Step 2: Implementar**

Mapa `jobs = new Map()`. `createJob()` crea
`{ id, phase:'inicio', progress:0, log:[], done:false, error:null, result:null }`.

Define `emit(id, onPhase, phase, progress, message)` que actualiza `phase`,
`progress` y `log` del trabajo y llama a `onPhase(phase, progress, message)`.

`runDeployJob` emite:

```js
emit(id, onPhase, 'build', 10, 'Construyendo el sitio…');
await publishImpl({ root });
emit(id, onPhase, 'preparando', 35, 'Preparando archivos…');
await deployImpl({ root, onPhase: (phase, progress, message) => emit(id, onPhase, phase, progress, message) });
emit(id, onPhase, 'listo', 100, 'Publicado.');
job.done = true;
job.result = result;
```

En `catch`, guarda `job.error = error.message`, emite fase `error` y relanza.
`getJob(id)` devuelve copia superficial con `log: [...job.log]`.

- [ ] **Step 3: Verificar**

`npm test` → suite en verde.

## Task 2: Fases en `deployToNetlify`

**Files:** `scripts/studio/netlify.mjs`, `tests/studio-netlify.test.js`

- [ ] **Step 1: Prueba**

Añade `onPhase` a un test existente de deploy y comprueba que recibe
`'creando'` y `'subiendo'` con `fetchImpl` simulado.

- [ ] **Step 2: Implementar**

Añade `onPhase = () => {}` a la firma de `deployToNetlify`. Llámalo:
- tras validar config/dist: `onPhase('creando', 45, 'Creando deploy…')`;
- antes de cada lote de `pool`: `onPhase('subiendo', 70 + (i/length)*20, 'Subiendo archivos…')`;
- antes del polling final: `onPhase('esperando', 92, 'Esperando a Netlify…')`.

- [ ] **Step 3: Verificar**

`npm test`.

## Task 3: Rutas del servidor fuera de la cola

**Files:** `scripts/studio/server.mjs`, `studio/api.js`, `tests/studio-server.test.js`

- [ ] **Step 1: Rutas**

Dentro de `if (url.pathname.startsWith('/api/'))`, **antes** de `serialize`,
añade un bloque `try/catch` propio para:

```js
  if (url.pathname === '/api/netlify/deploy/start' && req.method === 'POST') {
    const { id } = createJob();
    runDeployJob({
      id,
      root,
      publishImpl: deps.publishImpl ?? publish,
      deployImpl: (args) => deployToNetlify({ root, ...netlifyDeps, ...args }),
      onPhase: () => {},
    }).catch(() => {});
    return send(res, 200, { id });
  }
  if (url.pathname === '/api/netlify/deploy/status' && req.method === 'GET') {
    const id = url.searchParams.get('id') ?? '';
    const job = getJob(id);
    if (!job) return send(res, 404, { error: 'Trabajo no encontrado.' });
    return send(res, 200, job);
  }
```

- [ ] **Step 2: Cliente**

En `api.js`: `netlifyDeployStart()` (POST) y `netlifyDeployStatus(id)` (GET).

- [ ] **Step 3: Prueba de servidor**

Con `deps.publishImpl`/`deps.deployImpl` simulados: `POST /start` → 200 con id;
`GET /status?id=…` → 200 con fase; id inexistente → 404. Comprobar que el
status responde mientras el worker sigue corriendo.

- [ ] **Step 4: Verificar**

`npm test`.

## Task 4: Panel flotante y animaciones

**Files:** `studio/upload-progress.js`, `studio/studio.js`, `studio/studio.css`, `studio/index.html`

- [ ] **Step 1: Panel**

`studio/upload-progress.js` exporta `showDeployProgress(api, { onDone })`:
crea `<div id="deploy-progress">` con lista de fases, barra, mensaje y sprite
animado por CSS (punto pulsante, check, cruz).Hace polling cada 700 ms mediante
`api.netlifyDeployStatus(id)`. Mensajes rotativos por fase (p. ej. “Preparando
las imágenes…”, “Subiendo solo lo que cambió…”).

- [ ] **Step 2: Cablear `runDeploy`**

En `publishNow()` (studio.js), sustituye `await api.netlifyDeploy()` por:

```js
const { id } = await api.netlifyDeployStart();
showDeployProgress(api, {
  onDone: (job) => {
    if (job.error) { toast(`No se pudo publicar: ${job.error}`); return; }
    netlifyStatus = job.result.status ?? netlifyStatus;
    showDeploy(job.result);
  },
});
```

- [ ] **Step 3: CSS y versión**

Estilos del panel con variables existentes; animaciones `@keyframes pulse`,
`pop` y `shake`. Sube CSS a `?v=20261117-11`.

- [ ] **Step 4: Verificar**

Navegador con rutas simuladas: fases avanzan, barra sube, animación de éxito y
de error; doble clic no crea dos trabajos; recargar no rompe nada.

## Task 5: Cierre

Documenta en `docs/studio.md` y `docs/deploy-netlify.md`; `npm test` y
`npm run build`; verificación final sin deploy real.
