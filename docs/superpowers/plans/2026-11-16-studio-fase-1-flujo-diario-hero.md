# Estudio — Fase 1: flujo diario y fondo del hero — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Añadir el cambio de fondo del hero desde el estudio, sincronizar la vista previa, avisar de cambios sin publicar, recordar el estado del estudio y permitir deshacer borrados desde el aviso.

**Architecture:** Se añade un generador de imágenes del hero en `scripts/studio/media.mjs` + `ffmpeg.mjs`, rutas nuevas en el servidor del estudio y controles en Inicio. La vista previa se controla desde un módulo puro `studio/preview.js`; el estado de UI vive en `studio/ui-state.js`; el aviso de publicación usa un digest SHA-1 calculado en `scripts/studio/netlify.mjs`.

**Tech Stack:** Node.js 20.19+, módulos ES, Vite en middleware, ffmpeg/ffprobe, `node:test`, HTML/CSS/JS sin framework.

**Spec:** `docs/superpowers/specs/2026-11-16-studio-flujo-edicion-publicacion-design.md`

**Alcance:** solo **fase 1**. Las fases 2 (edición/biblioteca) y 3 (publicación/checklist) se planifican por separado al cerrar esta, como acordamos.

## Global Constraints

- El proyecto **no es un repositorio git**. No hay commits: cada tarea termina guardando los archivos en disco y ejecutando las pruebas indicadas.
- No se ejecuta ningún deploy real de Netlify ni se consumen créditos.
- No se añaden dependencias nuevas.
- La suite base debe seguir en **71/71**. Cada tarea añade sus propias pruebas.
- La UI del estudio está en español.
- No se modifica el CSS ni el JS del sitio publicado. El único cambio en el sitio es el `?v=` de `hero-reveal` en `index.html`.
- El fondo del hero se guarda en `assets/img/hero-reveal-1200.{avif,webp}` y `hero-reveal-2000.{avif,webp}`.
- Formatos de subida del hero: JPG, PNG, WebP. Máximo 25 MB. Recorte centrado a 3:2: 1200×800 y 2000×1333.
- La versión del hero vive en `index.html`; no se añade a `content/site.json`.
- `localStorage` del estudio usa la clave `dgv-studio-ui-v1`.
- Las rutas nuevas respetan el guard de origen local existente.
- Cada fase sube el `?v=` del enlace CSS de `studio/index.html`. Esta fase usa `?v=20261116-3`.
- Los tests no deben depender de la red real ni del estado del proyecto: usan raíces temporales y `fetch` simulado.

## Review Focus

1. **Subir un fondo vertical o panorámico:** el recorte 3:2 no debe deformar la imagen, deben existir las cuatro variantes y el HTML debe quedar con la versión nueva. Lo cubre Task 1.
2. **Slug de biblioteca inexistente o archivo faltante:** la ruta debe responder 404, no dejar archivos parciales y no tocar el HTML. Lo cubre Task 2.
3. **Iframe de vista previa aún cargando:** pedir una sección no debe lanzar una excepción; debe quedar pendiente y aplicarse en `load`. Lo cubre Task 4.
4. **`localStorage` no disponible o lleno:** el estudio debe seguir funcionando y recordar el estado solo en memoria. Lo cubre Task 8.
5. **Varios borrados seguidos y Deshacer:** el aviso debe deshacer el último cambio y no uno anterior. Lo cubre Task 10 con una prueba de store.

---

## Task 1: Generación y versión del fondo del hero

**Files:**
- Modify: `scripts/studio/ffmpeg.mjs`
- Modify: `scripts/studio/media.mjs`
- Create: `tests/studio-hero-reveal.test.js`

**Interfaces:**
- Produces: `encodeHeroReveal({ input, output, width, height, format })`
- Produces: `bumpHeroRevealVersion(html, version) => string`
- Produces: `readHeroRevealVersion(html) => number`
- Produces: `saveHeroReveal({ root, buffer, filename, now }) => Promise<{ version: number }>`
- Produces: `saveHeroRevealFromLibrary({ root, slug, now }) => Promise<{ version: number }>`

- [ ] **Step 1: Escribir las pruebas de versión y lectura**

Crea `tests/studio-hero-reveal.test.js` con este contenido inicial:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  bumpHeroRevealVersion,
  readHeroRevealVersion,
  saveHeroReveal,
  saveHeroRevealFromLibrary,
} from '../scripts/studio/media.mjs';
import { probe } from '../scripts/studio/ffmpeg.mjs';

const run = promisify(execFile);

async function tinyPng(root, name = 'fondo.png') {
  const file = join(root, name);
  await run('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'color=c=blue:s=64x48:d=1',
    '-frames:v',
    '1',
    file,
  ]);
  return file;
}

test('bumpHeroRevealVersion actualiza las cuatro URLs y respeta el resto', () => {
  const html =
    '<link href="/img/hero-reveal-1200.webp?v=1"><img src="/img/hero-reveal-1200.webp?v=1" srcset="/img/hero-reveal-2000.avif?v=1 2000w, /img/hero-reveal-2000.webp?v=1 2000w"><img src="/img/portrait-900.webp?v=4">';
  const next = bumpHeroRevealVersion(html, 7);
  assert.match(next, /hero-reveal-1200\.webp\?v=7/);
  assert.match(next, /hero-reveal-2000\.avif\?v=7/);
  assert.match(next, /hero-reveal-2000\.webp\?v=7/);
  assert.match(next, /portrait-900\.webp\?v=4/);
  assert.doesNotMatch(next, /hero-reveal-1200\.webp\?v=1/);
});

test('readHeroRevealVersion devuelve la versión del HTML o 1', () => {
  assert.equal(readHeroRevealVersion('<img src="/img/hero-reveal-1200.webp?v=42">'), 42);
  assert.equal(readHeroRevealVersion('<img src="/img/hero-reveal-1200.webp">'), 1);
});
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `node --test tests/studio-hero-reveal.test.js`

Expected: FAIL porque `media.mjs` todavía no exporta `bumpHeroRevealVersion` ni `readHeroRevealVersion`.

- [ ] **Step 3: Implementar versión y lectura en `media.mjs`**

Añade al final de `scripts/studio/media.mjs`:

```js
const HERO_REVEAL_SIZES = [
  { width: 1200, height: 800 },
  { width: 2000, height: 1333 },
];
const HERO_REVEAL_FORMATS = ['avif', 'webp'];
const HERO_REVEAL_MAX = 25 * 1024 * 1024;

export function bumpHeroRevealVersion(html, version) {
  return String(html).replace(
    /(hero-reveal-(?:1200|2000)\.(?:avif|webp))(?:\?v=\d+)?/g,
    `$1?v=${version}`
  );
}

export function readHeroRevealVersion(html) {
  const match = String(html).match(/hero-reveal-1200\.webp\?v=(\d+)/);
  return match ? Number(match[1]) : 1;
}
```

- [ ] **Step 4: Ejecutar y verificar que pasan las pruebas de versión**

Run: `node --test tests/studio-hero-reveal.test.js`

Expected: PASS de los dos primeros tests.

- [ ] **Step 5: Añadir la prueba de generación**

Añade al mismo archivo:

```js
test('saveHeroReveal genera cuatro variantes y sube la versión', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-hero-'));
  await mkdir(join(root, 'assets', 'img'), { recursive: true });
  await writeFile(
    join(root, 'index.html'),
    '<img src="/img/hero-reveal-1200.webp?v=1" srcset="/img/hero-reveal-2000.webp?v=1 2000w">'
  );
  const buffer = await readFile(await tinyPng(root));

  const result = await saveHeroReveal({
    root,
    buffer,
    filename: 'fondo.png',
    now: new Date(1760000000000),
  });

  assert.equal(result.version, 1760000000000);
  for (const file of [
    'hero-reveal-1200.avif',
    'hero-reveal-1200.webp',
    'hero-reveal-2000.avif',
    'hero-reveal-2000.webp',
  ]) {
    assert.ok((await stat(join(root, 'assets', 'img', file))).size > 100, file);
  }
  const html = await readFile(join(root, 'index.html'), 'utf8');
  assert.match(html, /hero-reveal-1200\.webp\?v=1760000000000/);
  assert.match(html, /hero-reveal-2000\.webp\?v=1760000000000/);
});

test('saveHeroReveal recorta una imagen vertical a 3:2', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-hero-vertical-'));
  await mkdir(join(root, 'assets', 'img'), { recursive: true });
  await writeFile(join(root, 'index.html'), '<img src="/img/hero-reveal-1200.webp?v=1">');
  const source = join(root, 'vertical.png');
  await run('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'color=c=red:s=48x64:d=1',
    '-frames:v',
    '1',
    source,
  ]);
  const buffer = await readFile(source);

  await saveHeroReveal({
    root,
    buffer,
    filename: 'vertical.png',
    now: new Date(1760000000002),
  });
  const size = await probe(join(root, 'assets', 'img', 'hero-reveal-1200.webp'));
  assert.deepEqual(size, { width: 1200, height: 800 });
});
```

- [ ] **Step 6: Ejecutar y verificar que falla**

Run: `node --test tests/studio-hero-reveal.test.js`

Expected: FAIL porque `saveHeroReveal` todavía no existe.

- [ ] **Step 7: Añadir `encodeHeroReveal` a `ffmpeg.mjs`**

Al final de `scripts/studio/ffmpeg.mjs`:

```js
export async function encodeHeroReveal({ input, output, width, height, format }) {
  const common = [
    '-y',
    '-loglevel',
    'error',
    '-i',
    input,
    '-vf',
    `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`,
    '-map_metadata',
    '-1',
  ];
  if (format === 'webp') {
    await run('ffmpeg', [
      ...common,
      '-c:v',
      'libwebp',
      '-quality',
      '82',
      '-compression_level',
      '5',
      '-preset',
      'photo',
      output,
    ]);
    return;
  }
  await run('ffmpeg', [
    ...common,
    '-c:v',
    'libsvtav1',
    '-preset',
    '8',
    '-crf',
    '26',
    '-still-picture',
    '1',
    '-pix_fmt',
    'yuv420p',
    '-svtav1-params',
    'pred-struct=1',
    output,
  ]);
}
```

- [ ] **Step 8: Implementar `writeHeroReveal`, `saveHeroReveal` y `saveHeroRevealFromLibrary`**

En `scripts/studio/media.mjs`, cambia el import de ffmpeg:

```js
import { probe, encodeImage, encodeHeroReveal } from './ffmpeg.mjs';
```

Y añade debajo de las funciones de versión:

```js
async function writeHeroReveal({ root, buffer, extension, now }) {
  if (buffer.length > HERO_REVEAL_MAX) {
    throw new Error('La imagen supera 25 MB.');
  }
  const source = join(root, 'content', `.hero-reveal-source${extension}`);
  await mkdir(join(root, 'content'), { recursive: true });
  await mkdir(join(root, 'assets', 'img'), { recursive: true });
  await writeFile(source, buffer);

  const pending = [];
  try {
    for (const { width, height } of HERO_REVEAL_SIZES) {
      for (const format of HERO_REVEAL_FORMATS) {
        const output = join(root, 'assets', 'img', `hero-reveal-${width}.${format}`);
        const temp = `${output}.tmp-${process.pid}.${format}`;
        await encodeHeroReveal({ input: source, output: temp, width, height, format });
        pending.push([temp, output]);
      }
    }
    for (const [temp, output] of pending) await rename(temp, output);
  } catch (error) {
    for (const [temp] of pending) await rm(temp, { force: true });
    throw error;
  }

  const version = now.getTime();
  const indexPath = join(root, 'index.html');
  const html = await readFile(indexPath, 'utf8');
  await writeFile(indexPath, bumpHeroRevealVersion(html, version));
  return { version };
}

export async function saveHeroReveal({ root, buffer, filename, now = new Date() }) {
  if (!IMAGE_EXT.test(filename)) throw new Error('Formato de imagen no admitido.');
  if (buffer.length > HERO_REVEAL_MAX) throw new Error('La imagen supera 25 MB.');
  const extension = filename.slice(filename.lastIndexOf('.')).toLowerCase();
  return writeHeroReveal({ root, buffer, extension, now });
}

export async function saveHeroRevealFromLibrary({ root, slug, now = new Date() }) {
  let library = { images: [] };
  try {
    library = JSON.parse(await readFile(join(root, 'content', 'library.json'), 'utf8'));
  } catch {}
  const image = library.images?.find((entry) => entry.slug === slug);
  if (!image) {
    const error = new Error(`No existe la imagen ${slug}.`);
    error.status = 404;
    throw error;
  }
  const source = join(root, 'FOTOS PARA LA GALERIA DE IMAGENES', image.file);
  let buffer;
  try {
    buffer = await readFile(source);
  } catch {
    const error = new Error(`Falta el archivo original de ${slug}.`);
    error.status = 404;
    throw error;
  }
  const extension = image.file.slice(image.file.lastIndexOf('.')).toLowerCase();
  return writeHeroReveal({ root, buffer, extension, now });
}
```

- [ ] **Step 9: Ejecutar la prueba de generación**

Run: `node --test tests/studio-hero-reveal.test.js`

Expected: PASS del test de `saveHeroReveal`.

- [ ] **Step 10: Añadir pruebas de biblioteca y rechazos**

Añade al mismo archivo:

```js
test('saveHeroRevealFromLibrary usa el original de la biblioteca', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-hero-lib-'));
  await mkdir(join(root, 'content'), { recursive: true });
  await mkdir(join(root, 'assets', 'img'), { recursive: true });
  await mkdir(join(root, 'FOTOS PARA LA GALERIA DE IMAGENES'), { recursive: true });
  await writeFile(join(root, 'index.html'), '<img src="/img/hero-reveal-1200.webp?v=1">');
  await tinyPng(root, join('FOTOS PARA LA GALERIA DE IMAGENES', 'fondo.png'));
  await writeFile(
    join(root, 'content', 'library.json'),
    JSON.stringify({ images: [{ slug: 'fondo', file: 'fondo.png' }] })
  );

  const result = await saveHeroRevealFromLibrary({
    root,
    slug: 'fondo',
    now: new Date(1760000000001),
  });
  assert.equal(result.version, 1760000000001);
  assert.ok((await stat(join(root, 'assets', 'img', 'hero-reveal-1200.webp'))).size > 100);

  await assert.rejects(
    () => saveHeroRevealFromLibrary({ root, slug: 'no-existe' }),
    (error) => error.status === 404
  );

  await writeFile(
    join(root, 'content', 'library.json'),
    JSON.stringify({ images: [{ slug: 'roto', file: 'no-existe.png' }] })
  );
  await assert.rejects(
    () => saveHeroRevealFromLibrary({ root, slug: 'roto' }),
    (error) => error.status === 404
  );
});

test('saveHeroReveal rechaza formatos y tamaños no válidos', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-hero-bad-'));
  await assert.rejects(
    () => saveHeroReveal({ root, buffer: Buffer.from('x'), filename: 'fondo.gif' }),
    /Formato de imagen no admitido/
  );
  await assert.rejects(
    () =>
      saveHeroReveal({
        root,
        buffer: Buffer.alloc(25 * 1024 * 1024 + 1),
        filename: 'fondo.png',
      }),
    /25 MB/
  );
});
```

- [ ] **Step 11: Ejecutar todas las pruebas del hero**

Run: `node --test tests/studio-hero-reveal.test.js`

Expected: PASS de los 6 tests.

- [ ] **Step 12: Guardar los cambios**

No hay commit. Verifica que solo cambiaron `scripts/studio/ffmpeg.mjs`, `scripts/studio/media.mjs` y `tests/studio-hero-reveal.test.js`.

---

## Task 2: Rutas del hero y API del navegador

**Files:**
- Modify: `scripts/studio/server.mjs`
- Modify: `studio/api.js`
- Create: `tests/studio-hero-reveal-route.test.js`

**Interfaces:**
- Consumes: `saveHeroReveal`, `saveHeroRevealFromLibrary`, `readHeroRevealVersion` de Task 1.
- Produces: rutas `GET /api/hero-reveal`, `POST /api/hero-reveal`, `POST /api/hero-reveal/library`.
- Produces: `api.heroRevealInfo()`, `api.uploadHeroReveal(file)`, `api.heroRevealFromLibrary(slug)`.

- [ ] **Step 1: Escribir la prueba de rutas con dependencias simuladas**

Crea `tests/studio-hero-reveal-route.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startStudioServer } from '../scripts/studio/server.mjs';

test('las rutas del hero leen, suben y eligen de biblioteca', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-hero-route-'));
  await writeFile(
    join(root, 'index.html'),
    '<img src="/img/hero-reveal-1200.webp?v=9">'
  );

  const studio = await startStudioServer({
    root,
    port: 0,
    middleware: (req, res) => res.end('site'),
    deps: {
      readHeroRevealVersion: (html) => {
        assert.match(html, /hero-reveal-1200/);
        return 9;
      },
      saveHeroReveal: async ({ filename, buffer }) => {
        assert.equal(filename, 'fondo.png');
        assert.equal(buffer.toString(), 'abc');
        return { version: 10 };
      },
      saveHeroRevealFromLibrary: async ({ slug }) => {
        if (slug === 'no-existe') {
          const error = new Error('No existe');
          error.status = 404;
          throw error;
        }
        return { version: 11 };
      },
    },
  });
  const base = `http://127.0.0.1:${studio.server.address().port}`;

  try {
    const info = await fetch(`${base}/api/hero-reveal`);
    assert.equal(info.status, 200);
    assert.deepEqual(await info.json(), { version: 9 });

    const upload = await fetch(`${base}/api/hero-reveal`, {
      method: 'POST',
      headers: { 'x-filename': 'fondo.png' },
      body: 'abc',
    });
    assert.equal(upload.status, 200);
    assert.deepEqual(await upload.json(), { version: 10 });

    const fromLibrary = await fetch(`${base}/api/hero-reveal/library`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slug: 'fondo' }),
    });
    assert.equal(fromLibrary.status, 200);
    assert.deepEqual(await fromLibrary.json(), { version: 11 });

    const missing = await fetch(`${base}/api/hero-reveal/library`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slug: 'no-existe' }),
    });
    assert.equal(missing.status, 404);

    const noSlug = await fetch(`${base}/api/hero-reveal/library`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(noSlug.status, 400);

    const noFile = await fetch(`${base}/api/hero-reveal`, { method: 'POST' });
    assert.equal(noFile.status, 400);
  } finally {
    await studio.close();
  }
});
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `node --test tests/studio-hero-reveal-route.test.js`

Expected: FAIL con 404 en `/api/hero-reveal`.

- [ ] **Step 3: Añadir imports y dependencias al servidor**

En `scripts/studio/server.mjs`:

```js
import { mkdir, readFile, rm } from 'node:fs/promises';
```

Cambia el import de media:

```js
import {
  saveImage,
  deleteLibraryImage,
  listTrash,
  restoreTrash,
  emptyTrash,
  saveReel,
  savePortrait,
  saveCv,
  saveInstagramQr,
  cleanOrphanMedia,
  saveHeroReveal,
  saveHeroRevealFromLibrary,
  readHeroRevealVersion,
} from './media.mjs';
```

Dentro de `startStudioServer`, después de `const fileExists = ...`:

```js
const heroRevealSave = deps.saveHeroReveal ?? saveHeroReveal;
const heroRevealFromLibrary = deps.saveHeroRevealFromLibrary ?? saveHeroRevealFromLibrary;
const heroRevealVersion = deps.readHeroRevealVersion ?? readHeroRevealVersion;
```

- [ ] **Step 4: Añadir las rutas después de `/api/portrait`**

Justo después del bloque de `/api/portrait`:

```js
if (url.pathname === '/api/hero-reveal' && req.method === 'GET') {
  const html = await readFile(join(root, 'index.html'), 'utf8');
  return send(res, 200, { version: heroRevealVersion(html) });
}

if (url.pathname === '/api/hero-reveal' && req.method === 'POST') {
  const filename = decodeURIComponent(req.headers['x-filename'] ?? '');
  if (!filename) return send(res, 400, { error: 'Falta x-filename.' });
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 25 * 1024 * 1024) {
      return send(res, 413, { error: 'Imagen demasiado grande.' });
    }
    chunks.push(chunk);
  }
  return send(
    res,
    200,
    await heroRevealSave({ root, filename, buffer: Buffer.concat(chunks) })
  );
}

if (url.pathname === '/api/hero-reveal/library' && req.method === 'POST') {
  const body = await readJsonBody(req);
  if (typeof body.slug !== 'string' || !body.slug) {
    return send(res, 400, { error: 'Falta el slug de la imagen.' });
  }
  return send(res, 200, await heroRevealFromLibrary({ root, slug: body.slug }));
}
```

- [ ] **Step 5: Ejecutar la prueba de rutas**

Run: `node --test tests/studio-hero-reveal-route.test.js`

Expected: PASS.

- [ ] **Step 6: Añadir los métodos al cliente API**

En `studio/api.js`, antes de `netlifyStatus`:

```js
heroRevealInfo: () => request('/api/hero-reveal'),
uploadHeroReveal(file) {
  return request('/api/hero-reveal', {
    method: 'POST',
    headers: { 'x-filename': encodeURIComponent(file.name) },
    body: file,
  });
},
heroRevealFromLibrary(slug) {
  return request('/api/hero-reveal/library', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ slug }),
  });
},
```

- [ ] **Step 7: Comprobar sintaxis y guardar**

Run: `node --check scripts/studio/server.mjs; node --check studio/api.js`

Expected: sin salida (sintaxis correcta).

---

## Task 3: Bloque “Fondo del hero” en Inicio

**Files:**
- Modify: `studio/panels/home.js`
- Modify: `studio/studio.css`

**Interfaces:**
- Consumes: `api.heroRevealInfo`, `api.uploadHeroReveal`, `api.heroRevealFromLibrary` de Task 2.
- Consumes: `openPicker` de `studio/pickers.js`.
- Consumes: `ctx.refreshPreview({ section })` (Task 5; en esta tarea se puede llamar aunque el argumento aún se ignore).

- [ ] **Step 1: Añadir el import del selector**

En `studio/panels/home.js`:

```js
import { textField, titleField, chipsField, languageTabs } from '../fields.js';
import { openPicker } from '../pickers.js';
```

- [ ] **Step 2: Añadir el estado de versión y la carga inicial**

Dentro de `mount(root, ctx)`, después de `const box = root.querySelector('#home');`:

```js
let heroVersion = 1;
ctx.api
  .heroRevealInfo()
  .then(({ version }) => {
    heroVersion = version;
    const image = box.querySelector('#hero-bg-preview');
    if (image) image.src = `/img/hero-reveal-1200.webp?v=${version}`;
  })
  .catch(() => {});
```

- [ ] **Step 3: Añadir el bloque antes del retrato**

Dentro de `render()`, antes de `const portrait = document.createElement('fieldset');`:

```js
const heroBackground = document.createElement('fieldset');
heroBackground.className = 'field';
heroBackground.innerHTML = '<legend>Fondo del hero</legend>';

const heroPreview = document.createElement('img');
heroPreview.id = 'hero-bg-preview';
heroPreview.className = 'case-preview hero-bg-preview';
heroPreview.src = `/img/hero-reveal-1200.webp?v=${heroVersion}`;
heroPreview.alt = '';
heroBackground.append(heroPreview);

const heroActions = document.createElement('div');
heroActions.className = 'toolbar';

const heroUploadLabel = document.createElement('label');
heroUploadLabel.className = 'upload';
heroUploadLabel.textContent = 'Subir fondo';
const heroUploadInput = document.createElement('input');
heroUploadInput.type = 'file';
heroUploadInput.accept = 'image/jpeg,image/png,image/webp';
heroUploadInput.hidden = true;
heroUploadLabel.append(heroUploadInput);
heroActions.append(heroUploadLabel);

const heroLibrary = document.createElement('button');
heroLibrary.type = 'button';
heroLibrary.textContent = 'Elegir de biblioteca';
heroActions.append(heroLibrary);
heroBackground.append(heroActions);

const heroHint = document.createElement('p');
heroHint.className = 'hint';
heroHint.textContent =
  'Se recorta a 3:2 y se genera AVIF/WebP para 1200 y 2000 px. Se mantiene el efecto de revelado con el cursor.';
heroBackground.append(heroHint);
box.append(heroBackground);

heroUploadInput.addEventListener('change', async () => {
  const file = heroUploadInput.files?.[0];
  if (!file) return;
  heroUploadInput.disabled = true;
  ctx.toast('Procesando fondo del hero…');
  try {
    const { version } = await ctx.api.uploadHeroReveal(file);
    heroVersion = version;
    heroPreview.src = `/img/hero-reveal-1200.webp?v=${version}`;
    ctx.toast('Fondo actualizado. Publícalo para que salga en la web.');
    ctx.refreshPreview({ section: 'inicio' });
    ctx.refreshNetlifyStatus();
  } catch (error) {
    ctx.toast(error.message);
  } finally {
    heroUploadInput.disabled = false;
    heroUploadInput.value = '';
  }
});

heroLibrary.addEventListener('click', () => {
  openPicker({
    ctx,
    mode: 'images',
    multiple: false,
    title: 'Elegir fondo del hero',
    onSelect: async ([image]) => {
      if (!image) return;
      ctx.toast('Procesando fondo del hero…');
      try {
        const { version } = await ctx.api.heroRevealFromLibrary(image.slug);
        heroVersion = version;
        heroPreview.src = `/img/hero-reveal-1200.webp?v=${version}`;
        ctx.toast('Fondo actualizado. Publícalo para que salga en la web.');
        ctx.refreshPreview({ section: 'inicio' });
        ctx.refreshNetlifyStatus();
      } catch (error) {
        ctx.toast(error.message);
      }
    },
  });
});
```

- [ ] **Step 4: Añadir el estilo de la miniatura**

En `studio/studio.css`, junto a `.case-preview`:

```css
.hero-bg-preview {
  width: 100%;
  max-width: 520px;
  aspect-ratio: 3 / 2;
  object-fit: cover;
  background: #080b0c;
}
```

- [ ] **Step 5: Verificar sintaxis**

Run: `node --check studio/panels/home.js`

Expected: sin salida.

- [ ] **Step 6: Prueba manual del bloque**

1. Asegura que el servidor del estudio está corriendo: `npm run studio`.
2. Abre `http://127.0.0.1:4317/studio/`.
3. Entra en **Inicio**.
4. Comprueba que aparece **Fondo del hero** con miniatura 3:2.
5. Pulsa **Elegir de biblioteca**, elige una foto y confirma.
6. Verifica que la miniatura cambia y que en `assets/img/` existen las cuatro variantes con fecha nueva.
7. No publiques.

---

## Task 4: Controlador puro de vista previa

**Files:**
- Create: `studio/preview.js`
- Create: `tests/studio-preview.test.js`

**Interfaces:**
- Produces: `SECTION_BY_PANEL`
- Produces: `sectionForPanel(panel) => string | null`
- Produces: `createPreviewController({ getFrame }) => { request(section), reload({ section }), onLoad() }`

- [ ] **Step 1: Escribir las pruebas del controlador**

Crea `tests/studio-preview.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPreviewController, sectionForPanel } from '../studio/preview.js';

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
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `node --test tests/studio-preview.test.js`

Expected: FAIL porque `studio/preview.js` no existe.

- [ ] **Step 3: Implementar el módulo**

Crea `studio/preview.js`:

```js
export const SECTION_BY_PANEL = {
  inicio: 'inicio',
  trabajo: 'trabajo',
  reels: 'reels',
  servicios: 'servicios',
  mejores: 'mejores',
  skills: 'skills',
  about: 'sobre-mi',
  contacto: 'contacto',
  cv: 'contacto',
  biblioteca: null,
  ajustes: null,
};

export function sectionForPanel(panel) {
  return SECTION_BY_PANEL[panel] ?? null;
}

export function createPreviewController({ getFrame }) {
  let pendingSection = null;

  function tryScroll(section) {
    const frame = getFrame();
    const document = frame?.contentDocument;
    if (!section || !document || document.readyState === 'loading') return false;
    const target = document.getElementById(section);
    if (!target) return false;
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return true;
  }

  function request(section) {
    if (!section) return;
    pendingSection = tryScroll(section) ? null : section;
  }

  function reload({ section = null } = {}) {
    const frame = getFrame();
    pendingSection = section;
    frame?.contentWindow?.location.reload();
  }

  function onLoad() {
    const section = pendingSection;
    pendingSection = null;
    if (section) tryScroll(section);
  }

  return { request, reload, onLoad };
}
```

- [ ] **Step 4: Ejecutar las pruebas**

Run: `node --test tests/studio-preview.test.js`

Expected: PASS de los 4 tests.

---

## Task 5: Integrar la vista previa y refrescar al guardar

**Files:**
- Modify: `studio/studio.js`
- Modify: `studio/panels/home.js`
- Modify: `studio/panels/contact.js`
- Modify: `studio/panels/library.js`
- Modify: `studio/panels/reels.js`
- Modify: `studio/panels/cv.js`

**Interfaces:**
- Consumes: `createPreviewController`, `sectionForPanel` de Task 4.
- Produces: `ctx.refreshPreview({ section } = {})`.

- [ ] **Step 1: Importar el controlador y crear la instancia**

En `studio/studio.js`, después de los imports:

```js
import { createPreviewController, sectionForPanel } from './preview.js';
```

Después de `const frame = document.querySelector('#preview-frame');`:

```js
const previewController = createPreviewController({ getFrame: () => frame });
```

- [ ] **Step 2: Reemplazar `refreshPreview`**

Sustituye la función actual:

```js
function refreshPreview() {
  frame.contentWindow?.location.reload();
}
```

Por:

```js
function refreshPreview({ section = sectionForPanel(currentPanel) } = {}) {
  if (preview.hidden) return;
  previewController.reload({ section });
}
```

- [ ] **Step 3: Enganchar el evento `load`**

Después de crear `previewController`:

```js
frame.addEventListener('load', () => previewController.onLoad());
```

- [ ] **Step 4: Pedir la sección al abrir un panel**

Sustituye `openPanel`:

```js
function openPanel(id) {
  currentPanel = id;
  [...nav.children].forEach((button) => button.classList.toggle('is-active', button.dataset.panel === id));
  panelRoot.innerHTML = '';
  panels[id].mount(panelRoot, ctx);
  previewController.request(sectionForPanel(id));
}
```

- [ ] **Step 5: Refrescar después de guardar**

En `save()`, después de `store.markSaved();`:

```js
refreshPreview();
await refreshNetlifyStatus();
```

- [ ] **Step 6: Ajustar el listener de Recargar**

Sustituye:

```js
document.querySelector('#reload-preview').addEventListener('click', refreshPreview);
```

Por:

```js
document.querySelector('#reload-preview').addEventListener('click', () => refreshPreview());
```

- [ ] **Step 7: Añadir sección a los refrescos de los paneles**

En `studio/panels/home.js`, cambia las dos llamadas de retrato/hero (si existe la de retrato):

```js
ctx.refreshPreview({ section: 'inicio' });
ctx.refreshNetlifyStatus();
```

En `studio/panels/contact.js`, cambia:

```js
ctx.refreshPreview({ section: 'contacto' });
ctx.refreshNetlifyStatus();
```

En `studio/panels/library.js`, cambia:

```js
ctx.refreshPreview({ section: 'trabajo' });
ctx.refreshNetlifyStatus();
```

En `studio/panels/cv.js`, después de `ctx.toast('CV actualizado. Guarda para publicarlo.');`:

```js
ctx.refreshPreview({ section: 'contacto' });
ctx.refreshNetlifyStatus();
```

En `studio/panels/reels.js`, después de `ctx.toast('Reel añadido. Guarda para publicarlo.');`:

```js
ctx.refreshPreview({ section: 'reels' });
ctx.refreshNetlifyStatus();
```

Y después de `ctx.toast('Reel reemplazado. Guarda para publicarlo.');`:

```js
ctx.refreshPreview({ section: 'reels' });
ctx.refreshNetlifyStatus();
```

- [ ] **Step 8: Comprobar sintaxis**

Run: `node --check studio/studio.js; node --check studio/panels/home.js; node --check studio/panels/contact.js; node --check studio/panels/library.js; node --check studio/panels/cv.js; node --check studio/panels/reels.js`

Expected: sin salida.

- [ ] **Step 9: Prueba manual**

1. Recarga el estudio con `Ctrl+F5`.
2. Abre **Trabajo** y comprueba que la vista previa salta a la galería.
3. Abre **Servicios** y comprueba que salta a servicios.
4. Haz un cambio pequeño, guarda y confirma que la vista previa se recarga y vuelve a la sección.
5. No publiques.

---

## Task 6: Digest de contenido y estado “sin publicar”

**Files:**
- Modify: `scripts/studio/netlify.mjs`
- Modify: `scripts/studio/server.mjs`
- Modify: `tests/studio-netlify.test.js`

**Interfaces:**
- Produces: `contentDigest(root) => Promise<string>` (SHA-1 hex).
- Extiende: `getNetlifyStatus({ file, fetchImpl, now, root })` con `outdated`, `publishedAt`.
- Extiende: `deployToNetlify` guarda `publishedDigest` y `publishedAt`.

- [ ] **Step 1: Añadir la prueba del digest**

En `tests/studio-netlify.test.js`, añade el import:

```js
import { contentDigest } from '../scripts/studio/netlify.mjs';
```

Y este test al final:

```js
test('marca cambios sin publicar comparando el digest', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-digest-'));
  await mkdir(join(root, 'content', 'i18n'), { recursive: true });
  await mkdir(join(root, 'css'), { recursive: true });
  await mkdir(join(root, 'js'), { recursive: true });
  await writeFile(join(root, 'content', 'site.json'), '{"name":"A"}');
  await writeFile(join(root, 'content', 'works.json'), '{"items":[]}');
  await writeFile(join(root, 'content', 'library.json'), '{"images":[]}');
  await writeFile(join(root, 'index.html'), '<html></html>');
  await writeFile(join(root, 'css', 'base.css'), 'body{}');
  await writeFile(join(root, 'js', 'main.js'), 'console.log(1)');

  const digest = await contentDigest(root);
  const file = join(root, 'netlify.json');
  await writeFile(
    file,
    JSON.stringify({
      token: 'secret-token',
      site: { id: 'site-1', name: 'x', url: 'https://x' },
      siteInput: 'x',
      usage: { month: '2026-11', count: 0 },
      publishedDigest: digest,
      publishedAt: now.toISOString(),
      lastDeploy: { id: 'studio-1', at: now.toISOString(), url: 'https://x' },
    })
  );
  let deployList = [{ id: 'studio-1', created_at: now.toISOString(), state: 'ready' }];
  const fetchImpl = async (url) => {
    if (url.includes('/deploys?per_page=100')) return response(200, deployList);
    throw new Error(`URL inesperada: ${url}`);
  };

  const published = await getNetlifyStatus({ file, fetchImpl, now, root });
  assert.equal(published.outdated, false);
  assert.equal(published.publishedAt, now.toISOString());

  await writeFile(join(root, 'content', 'site.json'), '{"name":"B"}');
  const changed = await getNetlifyStatus({ file, fetchImpl, now, root });
  assert.equal(changed.outdated, true);

  deployList = [{ id: 'drop-1', created_at: now.toISOString(), state: 'ready' }];
  const external = await getNetlifyStatus({ file, fetchImpl, now, root });
  assert.equal(external.outdated, null);
  assert.equal(external.externalDeploy, true);
});
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `node --test tests/studio-netlify.test.js`

Expected: FAIL porque `contentDigest` no existe o `outdated` es `undefined`.

- [ ] **Step 3: Implementar `contentDigest`**

En `scripts/studio/netlify.mjs`, después de `monthKey`:

```js
async function walkFiles(dir) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const files = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkFiles(full)).map((file) => join(entry.name, file)));
    } else if (entry.isFile()) {
      files.push(entry.name);
    }
  }
  return files;
}

export async function contentDigest(root) {
  const hash = createHash('sha1');
  const fixed = [
    'content/site.json',
    'content/works.json',
    'content/reels.json',
    'content/services.json',
    'content/best-works.json',
    'content/skills.json',
    'content/i18n/es.json',
    'content/i18n/en.json',
    'content/i18n/pt.json',
    'content/library.json',
    'index.html',
  ];
  for (const relativePath of fixed) {
    try {
      hash.update(relativePath).update('\0').update(await readFile(join(root, relativePath)));
    } catch {}
  }
  for (const dir of ['css', 'js']) {
    for (const relativePath of await walkFiles(join(root, dir))) {
      const full = join(root, dir, relativePath);
      hash.update(`${dir}/${relativePath}`).update('\0').update(await readFile(full));
    }
  }
  return hash.digest('hex');
}
```

- [ ] **Step 4: Extender `getNetlifyStatus`**

Cambia la firma a:

```js
export async function getNetlifyStatus({
  file = configFile(),
  fetchImpl = fetch,
  now = new Date(),
  root = null,
} = {}) {
```

En las tres ramas de retorno añade `outdated: null` y `publishedAt: config.publishedAt ?? null` (en la rama sin configuración usa `null`).

Antes del `return` final, calcula:

```js
const publishedDigest = config.publishedDigest ?? null;
const currentDigest = root ? await contentDigest(root).catch(() => null) : null;
const externalDeploy = Boolean(
  config.lastDeploy?.id && latestDeploy?.id && latestDeploy.id !== config.lastDeploy.id
);
const outdated =
  !externalDeploy && publishedDigest && currentDigest
    ? currentDigest !== publishedDigest
    : null;
```

Para eso necesitas `latestDeploy`. En el bloque que ya llama a `/deploys?per_page=100`, declara `let latestDeploy = null;` antes del `try`, y después de leer `deploys` asigna:

```js
latestDeploy = deploys[0] ?? null;
```

En el `return` final añade:

```js
outdated,
externalDeploy,
publishedAt: config.publishedAt ?? null,
```

- [ ] **Step 5: Guardar el digest al publicar**

En `deployToNetlify`, antes de construir `nextConfig`:

```js
const publishedDigest = await contentDigest(root).catch(() => null);
```

Y en `nextConfig` añade:

```js
publishedDigest,
publishedAt: now.toISOString(),
```

En el `status` de retorno, pasa `root`:

```js
status: await getNetlifyStatus({ file, fetchImpl, now, root }),
```

- [ ] **Step 6: Conservar el digest al conectar**

En `connectNetlify`, dentro del objeto que escribe `writeConfig`, añade:

```js
publishedDigest: previous.publishedDigest ?? null,
publishedAt: previous.publishedAt ?? null,
```

- [ ] **Step 7: Pasar `root` desde el servidor**

En `scripts/studio/server.mjs`, cambia la ruta:

```js
if (url.pathname === '/api/netlify' && req.method === 'GET') {
  return send(res, 200, await getNetlifyStatus({ root }));
}
```

- [ ] **Step 8: Añadir la comprobación del deploy**

En el test existente `publica por digest...`, después de leer `saved`:

```js
assert.match(saved.publishedDigest, /^[a-f0-9]{40}$/);
assert.ok(saved.publishedAt);
```

- [ ] **Step 9: Ejecutar la suite de Netlify**

Run: `node --test tests/studio-netlify.test.js`

Expected: PASS de todos los tests (incluido el nuevo).

- [ ] **Step 10: Comprobar sintaxis**

Run: `node --check scripts/studio/netlify.mjs; node --check scripts/studio/server.mjs`

Expected: sin salida.

---

## Task 7: Indicador de publicación en la cabecera

**Files:**
- Modify: `studio/index.html`
- Modify: `studio/studio.js`
- Modify: `studio/studio.css`

**Interfaces:**
- Consumes: `netlifyStatus.outdated`, `netlifyStatus.publishedAt`, `netlifyStatus.lastDeploy` de Task 6.

- [ ] **Step 1: Añadir el botón al HTML**

En `studio/index.html`, antes del botón **Subir**:

```html
<button id="deploy-state" type="button" class="deploy-state" title="Estado de publicación"><span class="long">Sin registro</span><span class="short">—</span></button>
```

- [ ] **Step 2: Añadir la referencia en `studio.js`**

Después de `const deployCount = ...`:

```js
const deployState = document.querySelector('#deploy-state');
```

- [ ] **Step 3: Actualizar `refreshNetlifyStatus`**

Sustituye la función por:

```js
function setDeployStateLabel(long, short) {
  const longNode = deployState.querySelector('.long');
  const shortNode = deployState.querySelector('.short');
  if (longNode) longNode.textContent = long;
  if (shortNode) shortNode.textContent = short;
  deployState.setAttribute('aria-label', long);
}

function renderDeployState() {
  if (!netlifyStatus.configured) {
    setDeployStateLabel('Sin registro', '—');
    deployState.dataset.state = 'unknown';
    deployState.disabled = true;
    deployState.title = 'Configura el token de Netlify en Ajustes.';
    return;
  }
  deployState.disabled = false;
  if (netlifyStatus.outdated === true) {
    setDeployStateLabel('Cambios sin publicar', '●');
    deployState.dataset.state = 'dirty';
    deployState.title = 'Hay cambios locales después de la última subida.';
  } else if (netlifyStatus.outdated === false) {
    setDeployStateLabel('Publicado', '✓');
    deployState.dataset.state = 'clean';
    deployState.title = 'El sitio live coincide con el contenido local.';
  } else {
    setDeployStateLabel('Sin registro', '—');
    deployState.dataset.state = 'unknown';
    deployState.title = 'No hay una subida registrada desde el estudio para comparar.';
  }
}

async function refreshNetlifyStatus() {
  try {
    netlifyStatus = await api.netlifyStatus();
  } catch (error) {
    netlifyStatus = {
      configured: false,
      limit: 20,
      remaining: 20,
      site: null,
      error: error.message,
      outdated: null,
      publishedAt: null,
      lastDeploy: null,
    };
  }

  renderDeployState();

  if (!netlifyStatus.configured) {
    deployCount.textContent = 'sin token';
    deployButton.disabled = true;
    deployButton.title = 'Configura el token de Netlify en Ajustes para publicar automáticamente.';
    return;
  }

  deployCount.textContent = `${netlifyStatus.remaining}/${netlifyStatus.limit}`;
  deployButton.disabled = netlifyStatus.remaining <= 0;
  deployButton.title = `Subida automática a ${netlifyStatus.site?.url ?? 'Netlify'} · quedan ${
    netlifyStatus.remaining
  } de ${netlifyStatus.limit} subidas estimadas este mes`;
}
```

- [ ] **Step 4: Añadir el diálogo de estado**

Después de `showDeploy`:

```js
function showPublishState() {
  const dialog = document.createElement('dialog');
  const last = netlifyStatus.publishedAt
    ? new Date(netlifyStatus.publishedAt).toLocaleString()
    : 'Sin registro';
  const deploy = netlifyStatus.lastDeploy?.at
    ? new Date(netlifyStatus.lastDeploy.at).toLocaleString()
    : 'Sin registro';
  dialog.innerHTML = `<h3>Estado de publicación</h3>
    <p><strong>Sitio:</strong> ${netlifyStatus.site?.url ?? 'Sin configurar'}</p>
    <p><strong>Última subida:</strong> ${deploy}</p>
    <p><strong>Contenido publicado:</strong> ${last}</p>
    <p><strong>Estado:</strong> ${
      netlifyStatus.outdated === true
        ? 'Hay cambios sin publicar'
        : netlifyStatus.outdated === false
          ? 'Publicado'
          : 'Sin registro de comparación'
    }</p>
    <p><strong>Subidas restantes:</strong> ${netlifyStatus.remaining} de ${netlifyStatus.limit}</p>
    <menu><button value="cancel">Cerrar</button></menu>`;
  document.body.append(dialog);
  dialog.querySelector('button[value=cancel]')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
}

deployState.addEventListener('click', showPublishState);
```

- [ ] **Step 5: Añadir estilos**

En `studio/studio.css`, junto a `.bar .badge`:

```css
.deploy-state {
  padding: 7px 10px;
  font-size: 11px;
  white-space: nowrap;
}
.deploy-state[data-state="clean"] {
  color: var(--ok);
  border-color: rgba(154, 201, 169, 0.35);
}
.deploy-state[data-state="dirty"] {
  color: var(--warn);
  border-color: rgba(228, 199, 155, 0.4);
}
.deploy-state[data-state="unknown"] {
  color: var(--muted);
}
```

- [ ] **Step 6: Comprobar sintaxis**

Run: `node --check studio/studio.js`

Expected: sin salida.

- [ ] **Step 7: Prueba manual**

1. Recarga el estudio.
2. La cabecera debe mostrar **Sin registro** mientras no haya `publishedDigest`.
3. Entra en Ajustes y comprueba que el token sigue vinculado.
4. No publiques.

---

## Task 8: Persistencia del estado del estudio

**Files:**
- Create: `studio/ui-state.js`
- Create: `tests/studio-ui-state.test.js`

**Interfaces:**
- Produces: `loadUiState(storage) => state`
- Produces: `saveUiState(state, storage)`
- Produces: `createUiState({ storage, panels }) => { get, panel, setPanel, lang, setLang, filter, setFilter, scroll, setScroll, reset }`

- [ ] **Step 1: Escribir las pruebas**

Crea `tests/studio-ui-state.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createUiState } from '../studio/ui-state.js';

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

test('ignora un panel que ya no existe', () => {
  const storage = memoryStorage({
    'dgv-studio-ui-v1': JSON.stringify({ panel: 'panel-viejo' }),
  });
  const ui = createUiState({ storage, panels: ['inicio', 'trabajo'] });
  assert.equal(ui.panel(), 'inicio');
});
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `node --test tests/studio-ui-state.test.js`

Expected: FAIL porque `studio/ui-state.js` no existe.

- [ ] **Step 3: Implementar el módulo**

Crea `studio/ui-state.js`:

```js
const KEY = 'dgv-studio-ui-v1';

const DEFAULT = {
  panel: 'inicio',
  langs: {},
  filters: { work: 'todo', libraryOnlyUnused: false },
  scroll: {},
};

function cloneDefault() {
  return structuredClone(DEFAULT);
}

export function loadUiState(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return cloneDefault();
    return {
      ...cloneDefault(),
      ...parsed,
      langs: { ...DEFAULT.langs, ...(parsed.langs ?? {}) },
      filters: { ...DEFAULT.filters, ...(parsed.filters ?? {}) },
      scroll: { ...DEFAULT.scroll, ...(parsed.scroll ?? {}) },
    };
  } catch {
    return cloneDefault();
  }
}

export function saveUiState(state, storage = globalThis.localStorage) {
  try {
    storage?.setItem(KEY, JSON.stringify(state));
  } catch {}
}

export function createUiState({ storage = globalThis.localStorage, panels = [] } = {}) {
  let state = loadUiState(storage);
  const validPanels = new Set(panels);
  if (validPanels.size && !validPanels.has(state.panel)) state.panel = 'inicio';
  const persist = () => saveUiState(state, storage);

  return {
    get: () => state,
    panel: () => state.panel,
    setPanel(panel) {
      state.panel = panel;
      persist();
    },
    lang(panel, fallback = 'es') {
      return state.langs[panel] ?? fallback;
    },
    setLang(panel, lang) {
      state.langs[panel] = lang;
      persist();
    },
    filter(key, fallback) {
      return state.filters[key] ?? fallback;
    },
    setFilter(key, value) {
      state.filters[key] = value;
      persist();
    },
    scroll(panel) {
      return Number(state.scroll[panel]) || 0;
    },
    setScroll(panel, value) {
      state.scroll[panel] = Math.max(0, Number(value) || 0);
      persist();
    },
    reset() {
      state = cloneDefault();
      persist();
    },
  };
}
```

- [ ] **Step 4: Ejecutar las pruebas**

Run: `node --test tests/studio-ui-state.test.js`

Expected: PASS de los 3 tests.

---

## Task 9: Conectar el estado de UI en el estudio y los paneles

**Files:**
- Modify: `studio/studio.js`
- Modify: `studio/panels/home.js`
- Modify: `studio/panels/work.js`
- Modify: `studio/panels/services.js`
- Modify: `studio/panels/best.js`
- Modify: `studio/panels/about.js`
- Modify: `studio/panels/contact.js`
- Modify: `studio/panels/skills.js`
- Modify: `studio/panels/library.js`

**Interfaces:**
- Consumes: `createUiState` de Task 8.
- Produces: `ctx.ui` con `lang`, `setLang`, `filter`, `setFilter`, `scroll`, `setScroll`.
- Produces: `ctx.undoLast()`.

- [ ] **Step 1: Importar y crear el estado**

En `studio/studio.js`:

```js
import { createUiState } from './ui-state.js';
```

Después de `const store = createStore(loaded.content);`:

```js
const ui = createUiState({ panels: Object.keys(panels) });
```

- [ ] **Step 2: Añadir `ui` y `undoLast` al contexto**

En el objeto `ctx`:

```js
ui,
undoLast,
```

Y define `undoLast` antes de `ctx`:

```js
function undoLast() {
  store.undo();
  openPanel(currentPanel);
  renderStatus();
}
```

- [ ] **Step 3: Guardar y restaurar scroll al cambiar de panel**

Sustituye `openPanel` por:

```js
function openPanel(id) {
  if (currentPanel && currentPanel !== id) ui.setScroll(currentPanel, panelRoot.scrollTop);
  currentPanel = id;
  ui.setPanel(id);
  [...nav.children].forEach((button) => button.classList.toggle('is-active', button.dataset.panel === id));
  panelRoot.innerHTML = '';
  panels[id].mount(panelRoot, ctx);
  previewController.request(sectionForPanel(id));
  requestAnimationFrame(() => {
    panelRoot.scrollTop = ui.scroll(id);
  });
}
```

Añade el listener de scroll antes de `openPanel`:

```js
let scrollTimer;
panelRoot.addEventListener('scroll', () => {
  if (!currentPanel) return;
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(() => ui.setScroll(currentPanel, panelRoot.scrollTop), 150);
});
```

- [ ] **Step 4: Arrancar con el panel recordado**

Sustituye al final:

```js
let currentPanel = 'inicio';
openPanel(currentPanel);
```

Por:

```js
let currentPanel = null;
openPanel(ui.panel());
```

- [ ] **Step 5: Persistir el idioma en los paneles con pestañas**

En cada archivo, sustituye `let lang = 'es';` por:

- `studio/panels/home.js`: `let lang = ctx.ui.lang('inicio', 'es');`
- `studio/panels/work.js`: `let lang = ctx.ui.lang('trabajo', 'es');` — cambia solo la declaración de `mount`, **no** la de `openAlt`.
- `studio/panels/services.js`: `let lang = ctx.ui.lang('servicios', 'es');`
- `studio/panels/best.js`: `let lang = ctx.ui.lang('mejores', 'es');`
- `studio/panels/about.js`: `let lang = ctx.ui.lang('about', 'es');`
- `studio/panels/contact.js`: `let lang = ctx.ui.lang('contacto', 'es');`
- `studio/panels/skills.js`: `let lang = ctx.ui.lang('skills', 'es');`

Y en cada callback de `languageTabs`, añade la persistencia antes de `render()`:

```js
languageTabs(lang, (next) => {
  lang = next;
  ctx.ui.setLang('inicio', next);
  render();
});
```

Usa el id correspondiente en cada panel: `inicio`, `trabajo`, `servicios`, `mejores`, `about`, `contacto`, `skills`.

En `skills.js`, el callback es el bucle de `LANGS`; añade:

```js
button.addEventListener('click', () => {
  lang = code;
  ctx.ui.setLang('skills', code);
  render();
});
```

- [ ] **Step 6: Persistir el filtro de Trabajo**

En `studio/panels/work.js`, cambia:

```js
let filter = 'todo';
```

Por:

```js
let filter = ctx.ui.filter('work', 'todo');
```

Y en el click de filtros:

```js
button.addEventListener('click', () => {
  filter = button.dataset.filter;
  ctx.ui.setFilter('work', filter);
  render();
});
```

- [ ] **Step 7: Persistir el filtro de Biblioteca**

En `studio/panels/library.js`, después de `const grid = ...`:

```js
const onlyUnusedInput = root.querySelector('#only-unused');
onlyUnusedInput.checked = Boolean(ctx.ui.filter('libraryOnlyUnused', false));
```

Cambia el listener:

```js
onlyUnusedInput.addEventListener('change', () => {
  ctx.ui.setFilter('libraryOnlyUnused', onlyUnusedInput.checked);
  renderLibrary();
});
```

Y en `renderLibrary`, usa `onlyUnusedInput.checked` en vez de `root.querySelector('#only-unused').checked`.

- [ ] **Step 8: Comprobar sintaxis**

Run: `node --check studio/studio.js; node --check studio/panels/home.js; node --check studio/panels/work.js; node --check studio/panels/services.js; node --check studio/panels/best.js; node --check studio/panels/about.js; node --check studio/panels/contact.js; node --check studio/panels/skills.js; node --check studio/panels/library.js`

Expected: sin salida.

- [ ] **Step 9: Prueba manual**

1. Recarga el estudio.
2. Abre Trabajo, elige una categoría, cambia a EN, baja el scroll.
3. Recarga la página: debe volver a Trabajo, misma categoría, EN y scroll.
4. Abre Servicios, cambia a PT, usa Deshacer: debe seguir en Servicios/PT.
5. Abre Biblioteca y activa “Solo sin usar”; recarga y comprueba que sigue activo.

---

## Task 10: Deshacer desde el aviso

**Files:**
- Modify: `studio/studio.js`
- Modify: `studio/studio.css`
- Modify: `studio/panels/work.js`
- Modify: `studio/panels/services.js`
- Modify: `studio/panels/best.js`
- Modify: `tests/studio-state.test.js`

**Interfaces:**
- Consumes: `ctx.undoLast()` de Task 9.
- Produces: `toast(message, { actionLabel, onAction, timeout })`.

- [ ] **Step 1: Añadir la prueba de regresión de undo**

En `tests/studio-state.test.js`, añade el import:

```js
import { removeGalleryItem } from '../studio/ops.js';
```

Y el test:

```js
test('deshacer tras quitar una foto restaura works y alts', () => {
  const store = createStore({
    works: { items: [{ slug: 'a', cat: 'retrato' }] },
    i18n: {
      es: { worksAlts: { a: 'A' } },
      en: { worksAlts: { a: 'A' } },
      pt: { worksAlts: { a: 'A' } },
    },
  });
  store.updateMany(['works', 'i18n'], (next) => removeGalleryItem(next, 'a'));
  assert.equal(store.get().works.items.length, 0);
  store.undo();
  assert.equal(store.get().works.items[0].slug, 'a');
  assert.equal(store.get().i18n.es.worksAlts.a, 'A');
});
```

- [ ] **Step 2: Ejecutar la prueba**

Run: `node --test tests/studio-state.test.js`

Expected: PASS. Es una prueba de regresión del comportamiento que usará el toast.

- [ ] **Step 3: Extender `toast`**

En `studio/studio.js`, sustituye:

```js
function toast(message) {
  const node = document.querySelector('#toast');
  node.textContent = message;
  node.classList.add('is-visible');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => node.classList.remove('is-visible'), 2600);
}
```

Por:

```js
function toast(message, { actionLabel = '', onAction = null, timeout = 2600 } = {}) {
  const node = document.querySelector('#toast');
  node.innerHTML = '';
  const text = document.createElement('span');
  text.textContent = message;
  node.append(text);
  if (actionLabel && onAction) {
    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'toast__action';
    action.textContent = actionLabel;
    action.addEventListener('click', () => {
      onAction();
      node.classList.remove('is-visible');
    });
    node.append(action);
  }
  node.classList.add('is-visible');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => node.classList.remove('is-visible'), timeout);
}
```

- [ ] **Step 4: Estilo del toast con acción**

En `studio/studio.css`, en `#toast`:

```css
#toast {
  display: flex;
  align-items: center;
  gap: 12px;
}
#toast.is-visible {
  pointer-events: auto;
}
#toast .toast__action {
  padding: 4px 9px;
  border-color: rgba(199, 215, 217, 0.35);
  background: rgba(199, 215, 217, 0.12);
  color: var(--text);
  font-size: 11px;
  font-weight: 700;
}
```

- [ ] **Step 5: Añadir Deshacer al quitar una foto**

En `studio/panels/work.js`, en el handler `[data-remove]`, después de `render();`:

```js
ctx.toast(`Foto ${card.dataset.slug} quitada.`, {
  actionLabel: 'Deshacer',
  timeout: 5000,
  onAction: () => ctx.undoLast(),
});
```

- [ ] **Step 6: Añadir Deshacer al quitar un servicio**

En `studio/panels/services.js`, en el handler del botón `Eliminar servicio`, elimina la confirmación y deja el borrado inmediato con Deshacer:

```js
removeButton.addEventListener('click', () => {
  ctx.store.updateMany(['services', 'i18n'], (next) => removeService(next, service.id));
  render();
  ctx.toast(`Servicio ${service.id} quitado.`, {
    actionLabel: 'Deshacer',
    timeout: 5000,
    onAction: () => ctx.undoLast(),
  });
});
```

- [ ] **Step 7: Añadir Deshacer al quitar un caso**

En `studio/panels/best.js`, en el handler `Eliminar caso`, elimina la confirmación y deja el borrado inmediato con Deshacer:

```js
remove.addEventListener('click', () => {
  ctx.store.updateMany(['bestWorks', 'i18n'], (next) => removeCase(next, item.id));
  render();
  ctx.toast(`Caso ${item.id} quitado.`, {
    actionLabel: 'Deshacer',
    timeout: 5000,
    onAction: () => ctx.undoLast(),
  });
});
```

- [ ] **Step 8: Comprobar sintaxis**

Run: `node --check studio/studio.js; node --check studio/panels/work.js; node --check studio/panels/services.js; node --check studio/panels/best.js`

Expected: sin salida.

- [ ] **Step 9: Prueba manual**

1. Abre Trabajo y quita una foto.
2. Pulsa **Deshacer** en el aviso: la foto vuelve.
3. Repite con un servicio y con un caso.
4. Quita dos fotos seguidas y pulsa Deshacer una vez: debe volver solo la última.
5. No guardes.

---

## Task 11: Documentación, versión del CSS y verificación de fase

**Files:**
- Modify: `studio/index.html`
- Modify: `README.md`
- Modify: `docs/studio.md`
- Modify: `docs/superpowers/plans/2026-11-15-studio-contenido-local-ledger.md`

- [ ] **Step 1: Subir la versión del CSS**

En `studio/index.html`, cambia:

```html
<link rel="stylesheet" href="/studio/studio.css?v=20261116-2" />
```

Por:

```html
<link rel="stylesheet" href="/studio/studio.css?v=20261116-3" />
```

- [ ] **Step 2: Documentar las funciones nuevas**

En `docs/studio.md`, añade una sección **Fondo del hero**:

```markdown
## Fondo del hero

En **Inicio → Fondo del hero** puedes cambiar la imagen que se revela con el
cursor detrás del fondo negro.

- **Subir fondo** acepta JPG, PNG o WebP de hasta 25 MB.
- **Elegir de biblioteca** reutiliza una foto ya subida.
- El estudio recorta a 3:2 y genera AVIF/WebP de 1200 y 2000 px.
- La imagen se guarda al momento; para que salga en la web hay que publicar.
```

Añade también:

```markdown
## Estado de publicación

La cabecera muestra **Publicado**, **Cambios sin publicar** o **Sin registro**.
El estado se calcula comparando el contenido, el HTML, el CSS y el JS con la
última subida hecha desde el estudio. Las subidas hechas con Netlify Drop no
tienen comparación y aparecen como **Sin registro**.

## Recordar el estado

El estudio recuerda el panel, la pestaña de idioma, el filtro y el scroll en
`localStorage`. Al usar Deshacer o Rehacer se conserva el contexto.

## Deshacer borrados

Al quitar una foto, un servicio o un caso, el aviso ofrece **Deshacer** durante
5 segundos. Restaura el último cambio completo.
```

- [ ] **Step 3: Actualizar el README**

En la sección del estudio, añade una frase:

```markdown
El fondo del hero se puede cambiar desde **Inicio → Fondo del hero**, subiendo
un archivo o eligiendo una foto de la biblioteca. La cabecera avisa si hay
cambios sin publicar, y el estudio recuerda panel, idioma, filtro y scroll.
```

- [ ] **Step 4: Añadir la entrada al ledger**

Al final de `docs/superpowers/plans/2026-11-15-studio-contenido-local-ledger.md`:

```markdown
Fase 1 (aprobada): flujo diario y fondo del hero. Implementados `saveHeroReveal`/`saveHeroRevealFromLibrary` con variantes AVIF/WebP 1200/2000 y versión en `index.html`; rutas `/api/hero-reveal` y control en Inicio. La vista previa se sincroniza con el panel y se refresca al guardar. La cabecera muestra `Publicado` / `Cambios sin publicar` / `Sin registro` usando un digest de contenido + HTML + CSS + JS guardado en la configuración local de Netlify. El estado del estudio (panel, idioma, filtro, scroll) se guarda en `localStorage`; los borrados de foto/servicio/caso ofrecen Deshacer en el aviso. Pruebas nuevas de hero, rutas, preview, UI state y digest; sin deploy real.
```

- [ ] **Step 5: Ejecutar la suite completa**

Run: `npm test`

Expected: PASS. La suite base 71/71 más los tests nuevos de hero, preview, UI state y digest. No debe fallar ningún test existente.

- [ ] **Step 6: Verificación manual final de fase 1**

1. `npm run studio`.
2. Abre el estudio con `Ctrl+F5`.
3. Inicio → Fondo del hero: sube un archivo y elige una foto de biblioteca.
4. Abre Trabajo/Servicios/Mejores: la preview salta a la sección.
5. Guarda un cambio: la preview se refresca y vuelve a la sección.
6. Recarga: se restauran panel, idioma, filtro y scroll.
7. Quita una foto y pulsa Deshacer.
8. Comprueba la cabecera: `Sin registro` o `Cambios sin publicar`, nunca un error.
9. No publiques.

- [ ] **Step 7: Guardar y reportar**

No hay commit. Reporta:
- Tests: número exacto de pasadas.
- Archivos modificados.
- Resultado manual de los 9 puntos.
- Confirmación de que no se ejecutó ningún deploy ni se consumieron créditos.
- Confirmación de que el contenido y el ZIP actuales no se tocaron.
