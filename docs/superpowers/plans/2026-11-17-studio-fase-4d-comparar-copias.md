# Estudio — Fase 4D: comparar copias — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans`. Pasos con checkbox (`- [ ]`).

**Goal:** Poder ver, antes de restaurar una copia, qué archivos contiene y cuáles difieren del contenido actual.

**Architecture:** Función pura `compareBackup({root,id})` en `content.mjs`, ruta `GET /api/backups/compare` y diálogo en Ajustes. La comparación no modifica nada.

**Tech Stack:** Node.js 20.19+, módulos ES, `node:test`, HTML/CSS/JS sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-11-17-studio-calidad-de-vida-ia-design.md` (bloque D).

## Global Constraints

- Sin git; el registro es el ledger `docs/superpowers/plans/2026-11-15-studio-contenido-local-ledger.md`.
- Sin deploy, sin publicar y sin restaurar nada durante las pruebas.
- Suite base **140/140**; cada tarea añade pruebas y la deja en verde.
- La comparación es solo lectura: no toca `content/` ni el store.
- CSS con caché-busting: este bloque usa `?v=20261117-7`.

## Review Focus

1. **Archivo borrado del contenido actual:** debe aparecer como `missing`, no como `equal`.
2. **Contenido idéntico:** debe aparecer como `equal` aunque el tamaño sea el mismo.
3. **Id de copia inválido:** la ruta debe responder 400 sin leer rutas fuera de `content/.backups`.
4. **Comparar no restaura:** después de abrir y cerrar el diálogo, el estado del estudio sigue **Limpio**.

---

## Task 1: Comparación pura

**Files:**
- Modify: `scripts/studio/content.mjs`
- Create: `tests/studio-backup-compare.test.js`

**Interfaces:**
- Produces: `compareBackup({ root, id }) -> { id, createdAt, files: [{ path, status, backupSize, currentSize }] }`.

- [ ] **Step 1: Prueba que falla**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compareBackup } from '../scripts/studio/content.mjs';

test('compareBackup marca iguales, distintos y missing', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-compare-'));
  await mkdir(join(root, 'content', 'site.json'), { recursive: true }).catch(() => {});
  await mkdir(join(root, 'content', '.backups', 'copia-1'), { recursive: true });
  await writeFile(join(root, 'content', 'site.json'), '{"a":1}');
  await writeFile(join(root, 'content', 'works.json'), '{"items":[]}');
  await writeFile(join(root, 'content', '.backups', 'copia-1', 'site.json'), '{"a":1}');
  await writeFile(join(root, 'content', '.backups', 'copia-1', 'works.json'), '{"items":[1]}');
  await writeFile(join(root, 'content', '.backups', 'copia-1', 'reels.json'), '[]');
  await writeFile(join(root, 'content', '.backups', 'copia-1', 'manifest.json'), JSON.stringify({
    id: 'copia-1', createdAt: '2026-11-17T00:00:00Z', files: ['content/site.json', 'content/works.json', 'content/reels.json'],
  }));
  try {
    const result = await compareBackup({ root, id: 'copia-1' });
    assert.deepEqual(result.files.map((f) => f.status), ['equal', 'different', 'missing']);
    assert.equal(result.files[0].backupSize, result.files[0].currentSize);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
```

- [ ] **Step 2: Verificar que falla**

Run: `node --test tests/studio-backup-compare.test.js`
Expected: FAIL con función no exportada.

- [ ] **Step 3: Implementar**

En `content.mjs`:

```js
export async function compareBackup({ root, id }) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(id)) {
    const error = new Error('Id de copia inválido.');
    error.status = 400;
    throw error;
  }
  const dir = join(root, 'content', '.backups', id);
  const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
  const files = [];
  for (const file of manifest.files ?? []) {
    const backupPath = join(dir, file);
    const currentPath = join(root, file);
    let backupBuffer = null;
    let currentBuffer = null;
    try { backupBuffer = await readFile(backupPath); } catch {}
    try { currentBuffer = await readFile(currentPath); } catch {}
    const status = !currentBuffer ? 'missing'
      : !backupBuffer ? 'missing'
      : backupBuffer.equals(currentBuffer) ? 'equal' : 'different';
    files.push({
      path: file,
      status,
      backupSize: backupBuffer?.length ?? 0,
      currentSize: currentBuffer?.length ?? 0,
    });
  }
  return { id, createdAt: manifest.createdAt, files };
}
```

- [ ] **Step 4: Verificar**

Run: `npm test` → suite en verde.

## Task 2: Ruta y UI

**Files:**
- Modify: `scripts/studio/server.mjs`, `studio/api.js`, `studio/panels/settings.js`, `studio/studio.css`, `tests/studio-server.test.js`

- [ ] **Step 1: Ruta**

En `server.mjs`, importa `compareBackup` y añade antes del 404:

```js
  if (url.pathname === '/api/backups/compare' && req.method === 'GET') {
    const id = url.searchParams.get('id') ?? '';
    if (!id) return send(res, 400, { error: 'Falta el id de la copia.' });
    return send(res, 200, await compareBackup({ root, id }));
  }
```

En `api.js`: `compareBackup: (id) => request(\`/api/backups/compare?id=${encodeURIComponent(id)}\`)`.

Prueba de servidor: con una copia mínima en el fixture, `GET /api/backups/compare?id=...` → 200 con `files`; sin `id` → 400.

- [ ] **Step 2: Botón Comparar**

En `settings.js`, junto a **Restaurar** en cada copia, añade un botón **Comparar** que abra un `<dialog>` con una tabla de `path / estado / tamaños`, usando `textContent`. El botón **Restaurar** sigue igual y tras restaurar se recarga la página.

CSS: tabla simple `.compare-backup-table` con celdas y colores `--ok` para `equal`, `--warn` para `different`, `--danger` para `missing`.

- [ ] **Step 3: Cierre**

Sube CSS a `?v=20261117-7`, documenta en `docs/studio.md` y el ledger. Verifica: comparar una copia sin restaurar deja el estado **Limpio**; id inválido da error sin tocar archivos; 1024/1366/1920 sin overflow.
