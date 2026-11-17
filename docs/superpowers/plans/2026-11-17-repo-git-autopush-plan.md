# Estudio — Repositorio privado y auto-push al publicar — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans`. Pasos con checkbox (`- [ ]`).

**Goal:** Respaldar el proyecto completo en un repositorio privado de GitHub y actualizarlo automáticamente cuando se publica en Netlify.

**Architecture:** Configuración única con `git init` + `.gitignore` + `gh repo create --private`. Módulo `git-sync.mjs` con `execFile` para commit/push, ejecutado por el servidor tras un deploy correcto. Sin credenciales nuevas en el proyecto.

**Tech Stack:** Node.js 20.19+, Git, GitHub CLI autenticado, `node:test`, HTML/CSS/JS.

**Spec:** `docs/superpowers/specs/2026-11-17-estudio-preview-vivo-progreso-git-design.md` (bloque C).

## Global Constraints

- Registro en el ledger `docs/superpowers/plans/2026-11-15-studio-contenido-local-ledger.md`.
- `gh` autenticado como DiegoT34 con scope `repo`; no guardar tokens en el proyecto.
- Sin push real durante pruebas; `execFile` inyectable.
- Suite base **150/150**; cada tarea la deja en verde.
- El repo remoto se crea **una sola vez**, con confirmación del nombre por parte del usuario.
- Si el push falla, el deploy publicado no se revierte: se muestra aviso.
- CSS con caché-busting: este bloque usa `?v=20261117-12`.

## Review Focus

1. Sin cambios → no crear commit vacío.
2. Push fallido → deploy sigue marcado como correcto y aviso visible.
3. Archivos temporales/pesados → no entran en el repo.
4. Doble deploy seguido → no se pusha dos veces si no hay cambios.
5. Repo ya inicializado → no rehacer `git init` ni `gh repo create`.

---

## Task 1: `git-sync.mjs`

**Files:** `scripts/studio/git-sync.mjs`, `tests/studio-git-sync.test.js`

**Interfaces:**
- Produces: `gitSync({ root, now, execImpl }) -> { committed, pushed, output, error }`.

- [ ] **Step 1: Pruebas que fallan**

```js
test('gitSync no hace commit si no hay cambios', async () => {
  const calls = [];
  const execImpl = (_cmd, args) => { calls.push(args.join(' ')); return Promise.resolve({ stdout: '' }); };
  const { gitSync } = await import('../scripts/studio/git-sync.mjs');
  const result = await gitSync({ root: process.cwd(), now: new Date('2026-11-17T10:00:00Z'), execImpl });
  assert.equal(result.committed, false);
  assert.equal(result.pushed, false);
  assert.ok(calls.some((call) => call.includes('diff --cached --quiet')));
});

test('gitSync hace commit y push cuando hay cambios', async () => {
  const calls = [];
  const execImpl = (_cmd, args) => {
    calls.push(args.join(' '));
    if (args[0] === 'diff' && args.includes('--quiet')) {
      return Promise.reject(Object.assign(new Error('hay cambios'), { code: 1 }));
    }
    return Promise.resolve({ stdout: '' });
  };
  const { gitSync } = await import('../scripts/studio/git-sync.mjs');
  const result = await gitSync({ root: process.cwd(), now: new Date('2026-11-17T10:00:00Z'), execImpl });
  assert.ok(calls.some((call) => call.includes('commit -m deploy:')));
  assert.ok(calls.some((call) => call.includes('push origin')));
  assert.equal(result.error, null);
});
```

Para el segundo test, simula que `diff --cached --quiet` falla para indicar que
sí hay cambios (lanza un error con `code === 1`).

- [ ] **Step 2: Implementar**

```js
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const exec = promisify(execFile);

export async function gitSync({ root, now = new Date(), execImpl = exec } = {}) {
  const run = (args) => execImpl('git', args, { cwd: root });
  const output = [];
  try {
    await run(['add', '-A']);
    let hasChanges = true;
    try {
      await run(['diff', '--cached', '--quiet']);
      hasChanges = false;
    } catch (error) {
      if (error.code !== 1) throw error;
    }
    if (!hasChanges) return { committed: false, pushed: false, output, error: null };
    const message = `deploy: ${now.toISOString().slice(0, 16).replace('T', ' ')}`;
    output.push((await run(['commit', '-m', message])).stdout);
    output.push((await run(['push', 'origin', 'HEAD'])).stdout);
    return { committed: true, pushed: true, output, error: null };
  } catch (error) {
    return { committed: false, pushed: false, output, error: error.message };
  }
}
```

- [ ] **Step 3: Verificar**

`npm test` → suite en verde.

## Task 2: Configuración inicial del repo (acción única)

**Files:** `.gitignore`, ledger

- [ ] **Step 1: `.gitignore`**

Crea `.gitignore` con:

```gitignore
node_modules/
dist/
publish/
.playwright-mcp/
.superpowers/
*.log
.env
content/.backups/
content/.trash/
```

- [ ] **Step 2: Ejecutar la configuración con permiso**

Tras aprobar el plan, ejecutar **una vez** (con el nombre confirmado por el
usuario):

```bash
git init
git add -A
git commit -m "chore: initial import"
gh repo create <nombre> --private --source=. --remote=origin --push
```

Verificar con `git remote -v` y `git log -1 --oneline`. No guardar la salida del
token de `gh` en ningún archivo del proyecto.

- [ ] **Step 3: Registrar**

Anota en el ledger el nombre del repo, la fecha y el commit inicial.

## Task 3: Integración con el deploy

**Files:** `scripts/studio/server.mjs`, `studio/studio.js`, `studio/api.js`, `tests/studio-server.test.js`

- [ ] **Step 1: Servidor**

En `runDeployJob`, tras un resultado correcto, llama a `gitSync({ root, execImpl: deps.gitExec })` y añade `job.gitSync` al resultado. Si falla, no cambia `job.done`/`job.phase`.

- [ ] **Step 2: UI**

En `showDeployProgress`, si `job.gitSync?.error`, muestra una línea
“Publicado en Netlify, pero no se pudo actualizar el repositorio: <error>”.
En el checklist **Antes de publicar**, añade información: “Al publicar se
actualizará el repositorio privado”.

- [ ] **Step 3: Prueba**

Con `deps.gitExec` simulado, verificar que un deploy correcto incluye
`gitSync` en el estado del trabajo y que un error de push no cambia la fase a
`error`.

- [ ] **Step 4: Verificar**

`npm test`.

## Task 4: Cierre

Documenta en `README.md`, `docs/studio.md` y `docs/deploy-netlify.md`;
`npm test` y `npm run build`; sube CSS a `?v=20261117-12`. Confirma que no se
hizo push real durante las pruebas.
