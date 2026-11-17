# Estudio local de contenido — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir un estudio local para editar fotos, reels, servicios, casos, skills, contacto, CV y textos ES/EN/PT, guardar con copias de seguridad y generar un ZIP listo para Netlify, sin cambiar el sitio publicado.

**Architecture:** El contenido pasa de módulos JS a JSON en `content/`, con envoltorios finos que conservan las exportaciones actuales. Un servidor local (`scripts/studio.mjs`) monta Vite en modo middleware y una API en `127.0.0.1` para leer/escribir contenido, procesar medios con ffmpeg, gestionar copias y papelera, y compilar el ZIP. El panel (`studio/`) es HTML/CSS/JS vanilla sin build propio.

**Tech Stack:** Node 24 (`node:test`, `node:http`), Vite 7, JavaScript vanilla ES modules, ffmpeg/ffprobe, `tar.exe` de Windows 10+, Playwright MCP para verificación visual.

**Spec:** `docs/superpowers/specs/2026-11-15-studio-contenido-local-design.md`

**Ledger:** `docs/superpowers/plans/2026-11-15-studio-contenido-local-ledger.md` (créalo al empezar y anota el resultado de cada checkpoint; no hay git).

## Global Constraints

- El proyecto **no es un repositorio git**. No hay `git add`, `git commit` ni ramas. Cada tarea termina con `npm test` (y `npm run build` cuando aplique) y un checkpoint funcional. No ejecutar `git init`.
- No añadir dependencias de runtime ni de desarrollo. Todo se resuelve con Node, Vite, ffmpeg/ffprobe y `tar.exe` ya presentes.
- Node 24, Vite 7, Windows 10+, ffmpeg y ffprobe en el `PATH`.
- El español es la fuente de verdad. EN y PT-BR deben tener exactamente la misma forma de claves que ES; las pruebas lo verifican.
- El sitio publicado no cambia de comportamiento ni de diseño. Solo cambia de dónde lee los datos.
- `studio/`, `content/`, `scripts/`, `tests/` y `docs/` **no** se copian a `dist/` ni se publican.
- La API escucha solo en `127.0.0.1`; rechaza orígenes que no sean localhost.
- Toda escritura de contenido es todo-o-nada, atómica y con copia previa en `content/.backups/`.
- Toda eliminación de medios va a `content/.trash/`; nunca se borra directo.
- Los textos de accesibilidad (`a11y.*`), mensajes del sistema, nombres de idioma y plantillas plurales quedan fijos.
- Tampoco se editan las plantillas de aria/alt de estructura: `hero.titleAria`, `hero.portraitAlt`, `about.imageAlt`, `best.imageAlt`, `reels.open`, `reels.caption` y `contact.qrAlt`. Los `worksAlts` de la galería sí son editables.
- Los slugs nuevos usan `^[a-z0-9]+(?:-[a-z0-9]+)*$`; los reels y el retrato suben su `version` para invalidar la caché del service worker.
- La interfaz del estudio está en español; los identificadores del código, en inglés.
- Mantener el flujo Netlify-ready: `npm run build`, `dist/` y ZIP con rutas `/`.

## Review Focus

Estos son los cinco fallos más probables que el spec implica y que hay que fijar con pruebas en las tareas correspondientes:

1. **La migración altera un valor** (cantidad de fotos, dimensiones, orden, `src` de reels o textos) y el sitio pierde contenido en silencio. Se fija con el snapshot de la Tarea 1 y la comparación de envoltorios.
2. **Un guardado parcial o una escritura interrumpida corrompe el JSON** y deja el sitio sin datos. Se fija con la Tarea 4: validación completa, todo-o-nada, temporal + rename y copia previa.
3. **Subir una imagen con nombre duplicado o inseguro pisa otra foto o sale de la carpeta**. Se fija en Tareas 2, 7 y 8 con slugs únicos y resolución segura de rutas.
4. **Borrar una imagen que sigue en uso rompe la galería, un servicio o un caso**. Se fija en la Tarea 8: la eliminación se bloquea si hay referencias y la papelera permite restaurar.
5. **Reemplazar un reel, un retrato o una foto deja la versión vieja en caché**. Se fija en Tareas 9 y 12: archivos nuevos, `version` nuevo y `?v=` actualizado.

---

## File Structure

```
content/
  manifest.json          versión de esquema
  site.json              identidad, contacto, redes, CV, stats, retrato
  works.json             categorías + orden/categoría de la galería
  reels.json             reels con src, póster y version
  services.json          servicios, medios y rotación
  best-works.json        casos destacados
  skills.json            herramientas, IA y soft skills
  library.json           imágenes y variantes (generado)
  i18n/{es,en,pt}.json   diccionarios
  .backups/              copias automáticas
  .trash/                papelera recuperable
  .portrait-source.png   PNG original del retrato
  legacy/                variantes 800/1200 retiradas (no se publica)
scripts/
  migrate-content.mjs    migración única JS -> JSON
  studio.mjs             arranque: Vite middleware + API + navegador
  studio/
    paths.mjs            slugs, rutas seguras, fechas, nombres de ZIP
    library.mjs          escaneo de imágenes y variantes
    ffmpeg.mjs           probe y codificación WebP/AVIF
    qr.mjs               render del QR de Instagram
    validate.mjs         validación de contenido
    content.mjs          lectura, hash, copias y escritura atómica
    media.mjs            imágenes, reels, retrato, CV, papelera
    publish.mjs          build, ZIP y preview compilada
    server.mjs           HTTP + rutas de la API
studio/
  index.html             panel
  studio.css             estilos del panel
  studio.js              arranque y navegación
  state.js               store, undo/redo, helpers puros
  api.js                 cliente de la API
  fields.js              campos reutilizables
  panels/*.js            un archivo por sección
tests/
  fixtures/              snapshot legacy y contenido mínimo
  content-migration.test.js
  studio-paths.test.js
  studio-library.test.js
  content-validation.test.js
  content-store.test.js
  studio-server.test.js
  studio-state.test.js
  studio-ops.test.js
  studio-media.test.js
  studio-trash.test.js
  studio-reel.test.js
  studio-services.test.js
  studio-best-skills.test.js
  studio-portrait.test.js
  studio-cv.test.js
  studio-coverage.test.js
  studio-publish.test.js
```

Responsabilidades: `paths` no conoce HTTP; `library` no conoce el panel; `validate` es puro; `content` orquesta disco; `media` orquesta ffmpeg; `server` traduce HTTP a esas funciones; `studio/` solo pinta y llama a la API. Los helpers puros viven en `studio/state.js` y se prueban con `node:test` sin DOM.

---

### Task 1: Migrar el contenido a JSON conservando el sitio

**Files:**
- Create: `scripts/capture-legacy.mjs`
- Create: `tests/fixtures/legacy-content.json`
- Create: `scripts/migrate-content.mjs`
- Create: `content/manifest.json`, `content/site.json`, `content/works.json`, `content/reels.json`, `content/services.json`, `content/best-works.json`, `content/skills.json`, `content/library.json`, `content/i18n/{es,en,pt}.json`
- Modify: `js/data/site.js`, `js/data/works.js`, `js/data/videos.js`, `js/data/services.js`, `js/data/best-works.js`, `js/data/skills.js`
- Modify: `js/i18n/es.js`, `js/i18n/en.js`, `js/i18n/pt.js`
- Test: `tests/content-migration.test.js`

**Interfaces:**
- Consumes: exportaciones actuales de `js/data/*.js` y `js/i18n/*.js`; `scripts/works-manifest.json` solo como referencia.
- Produces: JSON en `content/` y los mismos exports actuales: `site`, `categories`, `works` (`{slug,w,h,cat}`), `verticalVideos` (`{id,src,poster}`), `services` (`{id,number,tagCount,media,rotate}`), `bestWorks`, `tools`, `aiTools`, `softSkills`, diccionarios ES/EN/PT.

- [ ] **Step 1: Guarda un snapshot del contenido actual**

Antes de tocar nada, copia los originales a `docs/superpowers/backups/2026-11-15-pre-studio/`:

```powershell
New-Item -ItemType Directory -Force docs\superpowers\backups\2026-11-15-pre-studio | Out-Null
Copy-Item -Recurse js\data docs\superpowers\backups\2026-11-15-pre-studio\data
Copy-Item js\i18n\es.js, js\i18n\en.js, js\i18n\pt.js docs\superpowers\backups\2026-11-15-pre-studio\
Copy-Item scripts\optimize-images.mjs, scripts\optimize-services.mjs docs\superpowers\backups\2026-11-15-pre-studio\
Copy-Item package.json, index.html docs\superpowers\backups\2026-11-15-pre-studio\
```

Crea `scripts/capture-legacy.mjs`:

```js
import { writeFile, mkdir } from 'node:fs/promises';
import { site } from '../js/data/site.js';
import { works, categories } from '../js/data/works.js';
import { verticalVideos } from '../js/data/videos.js';
import { services } from '../js/data/services.js';
import { bestWorks } from '../js/data/best-works.js';
import { tools, aiTools, softSkills } from '../js/data/skills.js';
import es from '../js/i18n/es.js';
import en from '../js/i18n/en.js';
import pt from '../js/i18n/pt.js';

const snapshot = {
  site,
  works,
  categories,
  reels: verticalVideos,
  services,
  bestWorks,
  skills: { tools, aiTools, softSkills },
  i18n: { es, en, pt },
};

await mkdir('tests/fixtures', { recursive: true });
await writeFile(
  'tests/fixtures/legacy-content.json',
  JSON.stringify(snapshot, null, 2)
);
console.log('Snapshot guardado en tests/fixtures/legacy-content.json');
```

Ejecuta:

```bash
node scripts/capture-legacy.mjs
```

Verifica que el archivo existe y contiene 89 `works`, 5 `reels`, 5 `services` y 8 `bestWorks`.

- [ ] **Step 2: Escribe la prueba que falla**

Crea `tests/content-migration.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import legacy from './fixtures/legacy-content.json' with { type: 'json' };
import site from '../content/site.json' with { type: 'json' };
import works from '../content/works.json' with { type: 'json' };
import library from '../content/library.json' with { type: 'json' };
import reels from '../content/reels.json' with { type: 'json' };
import services from '../content/services.json' with { type: 'json' };
import bestWorks from '../content/best-works.json' with { type: 'json' };
import skills from '../content/skills.json' with { type: 'json' };
import es from '../content/i18n/es.json' with { type: 'json' };
import en from '../content/i18n/en.json' with { type: 'json' };
import pt from '../content/i18n/pt.json' with { type: 'json' };

const bySlug = new Map(library.images.map((image) => [image.slug, image]));

test('la galería conserva orden, categorías y dimensiones', () => {
  assert.equal(works.items.length, legacy.works.length);
  assert.deepEqual(
    works.items.map((item) => item.slug),
    legacy.works.map((work) => work.slug)
  );
  works.items.forEach((item, index) => {
    const before = legacy.works[index];
    assert.equal(item.cat, before.cat, item.slug);
    assert.equal(bySlug.get(item.slug).w, before.w, item.slug);
    assert.equal(bySlug.get(item.slug).h, before.h, item.slug);
  });
});

test('reels conservan id, src base y versión', () => {
  assert.equal(reels.length, legacy.reels.length);
  reels.forEach((reel, index) => {
    const before = legacy.reels[index];
    assert.equal(reel.id, before.id);
    assert.equal(reel.src, before.src.replace(/\?v=\d+$/, ''));
    assert.ok(Number.isInteger(reel.version));
  });
});

test('servicios y casos conservan ids y orden', () => {
  assert.deepEqual(services.map((item) => item.id), legacy.services.map((item) => item.id));
  assert.deepEqual(bestWorks.map((item) => item.id), legacy.bestWorks.map((item) => item.id));
});

test('skills conserva las listas', () => {
  assert.deepEqual(skills.tools.map((tool) => tool.id), legacy.skills.tools.map((tool) => tool.id));
  assert.deepEqual(skills.aiTools.map((tool) => tool.id), legacy.skills.aiTools.map((tool) => tool.id));
  assert.deepEqual(skills.softSkills, legacy.skills.softSkills);
});

test('los diccionarios y los datos generales no cambian', () => {
  assert.deepEqual(es, legacy.i18n.es);
  assert.deepEqual(en, legacy.i18n.en);
  assert.deepEqual(pt, legacy.i18n.pt);
  assert.equal(site.email, legacy.site.email);
  assert.equal(site.phoneHref, legacy.site.phoneHref);
  assert.equal(site.stats.length, legacy.site.stats.length);
});
```

- [ ] **Step 3: Ejecuta la prueba para ver que falla**

Run: `node --test tests/content-migration.test.js`

Expected: FAIL con `ERR_MODULE_NOT_FOUND` para `../content/site.json`.

- [ ] **Step 4: Escribe y ejecuta la migración**

Crea `scripts/migrate-content.mjs`:

```js
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { site } from '../js/data/site.js';
import { works, categories } from '../js/data/works.js';
import { verticalVideos } from '../js/data/videos.js';
import { services } from '../js/data/services.js';
import { bestWorks } from '../js/data/best-works.js';
import { tools, aiTools, softSkills } from '../js/data/skills.js';
import es from '../js/i18n/es.js';
import en from '../js/i18n/en.js';
import pt from '../js/i18n/pt.js';

const run = promisify(execFile);
const SOURCE = 'FOTOS PARA LA GALERIA DE IMAGENES';
const WIDTHS = [480, 1000, 1600];

const slugify = (name) =>
  name
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\.(jpe?g|png|webp)$/i, '')
    .replace(/&/g, 'y')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

async function probe(file) {
  const { stdout } = await run('ffprobe', [
    '-v', 'error',
    '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height',
    '-of', 'json',
    file,
  ]);
  const stream = JSON.parse(stdout).streams[0];
  return { width: stream.width, height: stream.height };
}

async function writeJson(name, value) {
  await writeFile(join('content', name), JSON.stringify(value, null, 2));
}

const files = (await readdir(SOURCE)).filter((file) => /\.(jpe?g|png|webp)$/i.test(file));
const worksBySlug = new Map(works.map((work) => [work.slug, work]));
const used = new Set();
const images = [];

for (const file of files.sort((a, b) => a.localeCompare(b))) {
  let slug = slugify(file);
  let suffix = 2;
  while (used.has(slug)) slug = `${slugify(file)}-${suffix++}`;
  used.add(slug);

  const abs = join(SOURCE, file);
  // Las 89 fotos de la galería ya tienen dimensiones verificadas en works.js:
  // se usan tal cual para no depender de la orientación EXIF que devuelve ffprobe.
  // Solo se sondean las imágenes que no están en la galería (las 3 de servicios).
  const known = worksBySlug.get(slug);
  const info = known ? { width: known.w, height: known.h } : await probe(abs);
  const stats = await stat(abs);
  images.push({
    slug,
    file,
    w: info.width,
    h: info.height,
    widths: WIDTHS,
    formats: ['avif', 'webp'],
    size: stats.size,
    mtimeMs: stats.mtimeMs,
  });
}

const missing = works.filter((work) => !used.has(work.slug));
if (missing.length) {
  throw new Error(`No se encontró el original de: ${missing.map((work) => work.slug).join(', ')}`);
}

await mkdir('content/i18n', { recursive: true });
await writeJson('manifest.json', { schemaVersion: 1 });
await writeJson('site.json', {
  ...site,
  portrait: { version: 4 },
});
await writeJson('works.json', {
  categories,
  items: works.map(({ slug, cat }) => ({ slug, cat })),
});
await writeJson('library.json', { images });
await writeJson(
  'reels.json',
  verticalVideos.map((reel) => ({
    id: reel.id,
    src: reel.src.replace(/\?v=\d+$/, ''),
    poster: reel.poster.replace(/\?v=\d+$/, ''),
    version: Number(new URL(reel.src, 'http://x').searchParams.get('v') ?? 1),
  }))
);
await writeJson('services.json', services);
await writeJson('best-works.json', bestWorks);
await writeJson('skills.json', { tools, aiTools, softSkills });
await writeJson('i18n/es.json', es);
await writeJson('i18n/en.json', en);
await writeJson('i18n/pt.json', pt);

console.log(`Migradas ${images.length} imágenes, ${works.length} fotos y 3 diccionarios.`);
```

Ejecuta:

```bash
node scripts/migrate-content.mjs
```

Expected: imprime `Migradas 92 imágenes, 89 fotos y 3 diccionarios.` y crea `content/`.

- [ ] **Step 5: Sustituye los módulos por envoltorios**

`js/data/site.js`:

```js
import siteData from '../../content/site.json' with { type: 'json' };

export const site = siteData;
```

`js/data/works.js`:

```js
import worksData from '../../content/works.json' with { type: 'json' };
import library from '../../content/library.json' with { type: 'json' };

const dimensions = new Map(library.images.map((image) => [image.slug, image]));

export const categories = worksData.categories;

export const works = worksData.items.map((item) => {
  const image = dimensions.get(item.slug);
  return {
    ...item,
    w: image?.w ?? 1600,
    h: image?.h ?? 1600,
  };
});

export const getWorkImage = (slug, width = 1000, format = 'webp') =>
  `/img/works/${slug}-${width}.${format}`;
```

`js/data/videos.js`:

```js
import reels from '../../content/reels.json' with { type: 'json' };

export const verticalVideos = reels.map(({ version, ...reel }) => ({
  ...reel,
  src: `${reel.src}?v=${version}`,
  poster: `${reel.poster}?v=${version}`,
}));
```

`js/data/services.js`:

```js
import servicesData from '../../content/services.json' with { type: 'json' };

export const services = servicesData;
```

`js/data/best-works.js`:

```js
import bestWorksData from '../../content/best-works.json' with { type: 'json' };

export const bestWorks = bestWorksData;
```

`js/data/skills.js`:

```js
import skillsData from '../../content/skills.json' with { type: 'json' };

export const tools = skillsData.tools;
export const aiTools = skillsData.aiTools;
export const softSkills = skillsData.softSkills;
```

`js/i18n/es.js` (igual para `en.js` y `pt.js`, cambiando el archivo):

```js
import es from '../../content/i18n/es.json' with { type: 'json' };

export default es;
```

- [ ] **Step 6: Comprueba que Vite acepta los imports JSON**

Run: `npm run build`

Expected: build correcto. Si Vite falla por `with { type: 'json' }`, aplica el respaldo del spec: el estudio escribirá módulos `.js` generados (`export default <JSON>`) en lugar de JSON para los diccionarios, manteniendo `content/` como fuente. No continúes con el respaldo sin anotar la decisión en el ledger.

- [ ] **Step 7: Ejecuta toda la suite y el checkpoint visual**

Run: `npm test`

Expected: las 16 pruebas actuales pasan, más las 5 nuevas de migración.

Run: `npm run dev` y abre `http://127.0.0.1:5173`.

Expected: galería con 89 fotos, 5 reels, servicios, casos, skills y los tres idiomas se ven igual que antes; consola sin errores.

- [ ] **Step 8: Checkpoint**

Anota en el ledger: valores migrados, resultado de `npm test`, tamaño de `dist` tras el build y cualquier diferencia visual. No hay commit.

---

### Task 2: Biblioteca única y sincronización de variantes

**Files:**
- Create: `scripts/studio/paths.mjs`
- Create: `scripts/studio/library.mjs`
- Create: `tests/studio-paths.test.js`
- Create: `tests/studio-library.test.js`
- Modify: `scripts/optimize-images.mjs`
- Modify: `content/services.json`
- Modify: `js/data/services.js`
- Modify: `scripts/optimize-services.mjs` (marcar obsoleto)

**Interfaces:**
- Consumes: `content/library.json` de la Tarea 1; `FOTOS PARA LA GALERIA DE IMAGENES`.
- Produces: `slugify(value)`, `uniqueSlug(base, taken)`, `timestamp(date)`, `zipName(date)`; `WIDTHS`, `FORMATS`, `planVariants(entry)`, `syncLibrary({ sourceDir, outDir, libraryFile, probe, encode })`; `services` resueltos desde slugs.

- [ ] **Step 1: Escribe las pruebas de rutas y biblioteca**

`tests/studio-paths.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { slugify, uniqueSlug, timestamp, zipName, assertInside } from '../scripts/studio/paths.mjs';

test('slugify normaliza acentos y separa palabras', () => {
  assert.equal(slugify('DISEÑO GRAFICO.jpg'), 'diseno-grafico');
  assert.equal(slugify('  MI FOTO (1).PNG '), 'mi-foto-1');
  assert.equal(slugify('a__b---c'), 'a-b-c');
});

test('uniqueSlug añade sufijo sin pisar', () => {
  const taken = new Set(['foto', 'foto-2']);
  assert.equal(uniqueSlug('foto', taken), 'foto-3');
  assert.equal(uniqueSlug('otra', taken), 'otra');
});

test('timestamp y zipName son estables', () => {
  const date = new Date(2026, 10, 15, 14, 30);
  assert.equal(timestamp(date), '2026-11-15-143000');
  assert.equal(zipName(date), 'portafolio-netlify-20261115-1430.zip');
});

test('assertInside bloquea rutas fuera del proyecto', () => {
  assert.throws(() => assertInside('C:/proyecto', 'C:/proyecto/../fuera'), /fuera/);
  assert.match(assertInside('C:/proyecto', 'C:/proyecto/publish/x.zip'), /x\.zip$/);
});
```

`tests/studio-library.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { syncLibrary, planVariants } from '../scripts/studio/library.mjs';

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'dgv-library-'));
  const sourceDir = join(root, 'source');
  const outDir = join(root, 'out');
  const libraryFile = join(root, 'library.json');
  await mkdir(sourceDir, { recursive: true });
  await writeFile(join(sourceDir, 'DISEÑO GRAFICO.jpg'), 'x');
  await writeFile(join(sourceDir, 'foto.jpg'), 'x');
  await writeFile(join(sourceDir, 'foto.png'), 'x');
  return { root, sourceDir, outDir, libraryFile };
}

const probe = async () => ({ width: 4000, height: 3000 });

test('planVariants genera 3 anchos x 2 formatos', () => {
  const variants = planVariants({ slug: 'foto' });
  assert.equal(variants.length, 6);
  assert.ok(variants.some((variant) => variant.file === 'foto-1000.avif'));
});

test('syncLibrary crea variantes, resuelve colisiones y es idempotente', async () => {
  const { sourceDir, outDir, libraryFile } = await fixture();
  let encodes = 0;
  const encode = async ({ output }) => {
    encodes += 1;
    // Supera MIN_BYTES para que la segunda sincronización no recodifique.
    await writeFile(output, 'variant'.padEnd(1200, 'x'));
  };

  const first = await syncLibrary({ sourceDir, outDir, libraryFile, probe, encode });
  assert.equal(first.images.length, 3);
  assert.equal(encodes, 18);
  assert.ok(first.images.some((image) => image.slug === 'diseno-grafico'));

  const second = await syncLibrary({ sourceDir, outDir, libraryFile, probe, encode });
  assert.equal(second.images.length, 3);
  assert.equal(encodes, 18);

  const files = await readdir(outDir);
  assert.equal(files.length, 18);
});
```

- [ ] **Step 2: Ejecuta las pruebas para ver que fallan**

Run: `node --test tests/studio-paths.test.js tests/studio-library.test.js`

Expected: FAIL con `ERR_MODULE_NOT_FOUND` para `scripts/studio/paths.mjs`.

- [ ] **Step 3: Implementa `paths.mjs`**

```js
import { isAbsolute, relative, resolve, sep } from 'node:path';

export function slugify(value) {
  return String(value)
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\.(jpe?g|png|webp|mp4|mov|webm|pdf)$/i, '')
    .replace(/&/g, 'y')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function uniqueSlug(base, taken) {
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}

export function timestamp(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

export function zipName(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  const stamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  return `portafolio-netlify-${stamp}-${pad(date.getHours())}${pad(date.getMinutes())}.zip`;
}

export function assertInside(root, target) {
  const rootAbs = resolve(root);
  const targetAbs = resolve(target);
  const rel = relative(rootAbs, targetAbs);
  if (rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error(`Ruta fuera del proyecto: ${target}`);
  }
  return targetAbs;
}

export function toPosix(value) {
  return value.split(sep).join('/');
}
```

Nota: `zipName` debe producir `portafolio-netlify-20261115-1430.zip`; la expresión anterior conserva el guion entre fecha y hora. Verifícalo con la prueba.

- [ ] **Step 4: Implementa `library.mjs`**

```js
import { mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { slugify, uniqueSlug } from './paths.mjs';

export const WIDTHS = [480, 1000, 1600];
export const FORMATS = ['avif', 'webp'];
const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;
const MIN_BYTES = 1000;

export function planVariants(entry) {
  return WIDTHS.flatMap((width) =>
    FORMATS.map((format) => ({
      width,
      format,
      file: `${entry.slug}-${width}.${format}`,
    }))
  );
}

async function size(file) {
  try {
    return (await stat(file)).size;
  } catch {
    return 0;
  }
}

export async function syncLibrary({ sourceDir, outDir, libraryFile, probe, encode }) {
  await mkdir(outDir, { recursive: true });
  const files = (await readdir(sourceDir)).filter((file) => IMAGE_EXT.test(file));

  let previous = { images: [] };
  try {
    previous = JSON.parse(await readFile(libraryFile, 'utf8'));
  } catch {}

  const previousByFile = new Map(previous.images.map((image) => [image.file, image]));
  const reserved = new Set(previous.images.map((image) => image.slug));
  const used = new Set();
  const images = [];
  const encoded = [];

  for (const file of files.sort((a, b) => a.localeCompare(b))) {
    const previousEntry = previousByFile.get(file);
    // Los slugs ya asignados se reservan: borrar o renombrar un archivo no
    // hace que otro herede su slug (y su caché). Los archivos conocidos
    // conservan siempre el slug que ya tenían.
    const slug =
      previousEntry && !used.has(previousEntry.slug)
        ? previousEntry.slug
        : uniqueSlug(slugify(file), new Set([...used, ...reserved]));
    used.add(slug);

    const abs = join(sourceDir, file);
    const stats = await stat(abs);
    let entry = previousEntry && previousEntry.slug === slug ? previousEntry : undefined;
    const changed = !entry || entry.size !== stats.size || entry.mtimeMs !== stats.mtimeMs;

    if (changed) {
      const { width, height } = await probe(abs);
      entry = {
        slug,
        file,
        w: width,
        h: height,
        widths: WIDTHS,
        formats: FORMATS,
        size: stats.size,
        mtimeMs: stats.mtimeMs,
      };
    }

    for (const width of WIDTHS) {
      for (const format of FORMATS) {
        const output = join(outDir, `${slug}-${width}.${format}`);
        // Si el original cambió, se regeneran todas sus variantes.
        if (!changed && (await size(output)) > MIN_BYTES) continue;
        await encode({ input: abs, output, width, format });
        encoded.push(output);
      }
    }

    images.push(entry);
  }

  const temp = `${libraryFile}.tmp-${process.pid}`;
  await writeFile(temp, JSON.stringify({ images }, null, 2));
  await rename(temp, libraryFile);
  return { images, encoded };
}
```

- [ ] **Step 5: Ejecuta las pruebas nuevas**

Run: `node --test tests/studio-paths.test.js tests/studio-library.test.js`

Expected: PASS. Corrige `zipName` si la prueba detecta un formato distinto.

- [ ] **Step 6: Reescribe `optimize-images.mjs` para usar la biblioteca**

Sustituye el cuerpo de `scripts/optimize-images.mjs` por:

```js
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { syncLibrary } from './studio/library.mjs';

const run = promisify(execFile);

async function probe(file) {
  const { stdout } = await run('ffprobe', [
    '-v', 'error',
    '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height',
    '-of', 'json',
    file,
  ]);
  const stream = JSON.parse(stdout).streams[0];
  return { width: stream.width, height: stream.height };
}

async function encode({ input, output, width, format }) {
  const common = [
    '-y', '-loglevel', 'error',
    '-i', input,
    '-vf', `scale='min(${width},iw)':-2`,
    '-map_metadata', '-1',
  ];
  if (format === 'webp') {
    await run('ffmpeg', [
      ...common,
      '-c:v', 'libwebp',
      '-quality', '82',
      '-compression_level', '5',
      '-preset', 'photo',
      output,
    ]);
    return;
  }
  await run('ffmpeg', [
    ...common,
    '-c:v', 'libsvtav1',
    '-preset', '8',
    '-crf', '26',
    '-still-picture', '1',
    '-pix_fmt', 'yuv420p',
    '-svtav1-params', 'pred-struct=1',
    output,
  ]);
}

const { images, encoded } = await syncLibrary({
  sourceDir: 'FOTOS PARA LA GALERIA DE IMAGENES',
  outDir: join('assets', 'img', 'works'),
  libraryFile: join('content', 'library.json'),
  probe,
  encode,
});

console.log(`Biblioteca: ${images.length} imágenes; ${encoded.length} variantes nuevas.`);
```

El retrato del hero se moverá al estudio en la Tarea 12; hasta entonces `assets/img/portrait-*.webp` ya existe y no hay que regenerarlo.

- [ ] **Step 7: Ejecuta la sincronización real**

Run: `npm run optimize`

Expected: detecta las 92 imágenes, no vuelve a codificar las 89 ya existentes y crea las variantes que faltan para `edicion`, `branding` y `diseno-grafico` (18 archivos nuevos). `content/library.json` tiene 92 entradas.

- [ ] **Step 8: Unifica los medios de servicios**

Convierte las imágenes de `content/services.json` a referencias por slug en los cinco servicios (`portrait`, `wedding`, `video`, `design`, `film`). Ejemplo:

```json
[
  {
    "id": "portrait",
    "media": [{ "type": "image", "slug": "mg-7832-1" }]
  },
  {
    "id": "video",
    "media": [
      { "type": "video", "src": "/video/reel-1.mp4", "poster": "/video/reel-1.jpg", "version": 2 },
      { "type": "image", "slug": "edicion" }
    ],
    "rotate": { "range": [3000, 5000] }
  }
]
```

Mantén `number`, `tagCount` y `rotate` como están en el JSON; se eliminan en la Tarea 10. Cada medio de video debe llevar `version: 2` (la misma que los reels actuales). Actualiza `js/data/services.js`:

```js
import servicesData from '../../content/services.json' with { type: 'json' };

const image = (slug, width = 1000) => ({
  type: 'image',
  src: `/img/works/${slug}-${width}.avif`,
  fallback: `/img/works/${slug}-${width}.webp`,
});

const withVersion = (value, version) =>
  `${value}${value.includes('?') ? '&' : '?'}v=${version}`;

export const services = servicesData.map((service) => ({
  ...service,
  media: service.media.map((item) => {
    if (item.type === 'image') return { ...item, ...image(item.slug) };
    const version = item.version ?? 1;
    return {
      ...item,
      src: withVersion(item.src, version),
      poster: withVersion(item.poster, version),
    };
  }),
}));
```

- [ ] **Step 9: Verifica build y sitio**

Run: `npm test`

Expected: todas las pruebas pasan.

Run: `npm run build` y abre el sitio compilado con `npm run preview`.

Expected: los servicios muestran las mismas imágenes; la sección de diseño usa las variantes de 1000 px sin 404 en la pestaña Red.

- [ ] **Step 10: Checkpoint**

Anota en el ledger: 92 entradas de biblioteca, variantes nuevas, resultado de `npm test` y comprobación visual de servicios.

---

### Task 3: Validación del contenido

**Files:**
- Create: `scripts/studio/validate.mjs`
- Test: `tests/content-validation.test.js`

**Interfaces:**
- Consumes: `content/*.json` y `library.json`.
- Produces: `validateContent({ content, library, fileExists })` → `{ errors: [{ path, message }], warnings: [{ path, message }] }`. `content` tiene la forma `{ manifest, site, works, reels, services, bestWorks, skills, i18n: { es, en, pt } }`.

- [ ] **Step 1: Escribe la prueba que falla**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import manifest from '../content/manifest.json' with { type: 'json' };
import site from '../content/site.json' with { type: 'json' };
import works from '../content/works.json' with { type: 'json' };
import reels from '../content/reels.json' with { type: 'json' };
import services from '../content/services.json' with { type: 'json' };
import bestWorks from '../content/best-works.json' with { type: 'json' };
import skills from '../content/skills.json' with { type: 'json' };
import es from '../content/i18n/es.json' with { type: 'json' };
import en from '../content/i18n/en.json' with { type: 'json' };
import pt from '../content/i18n/pt.json' with { type: 'json' };
import library from '../content/library.json' with { type: 'json' };
import { validateContent } from '../scripts/studio/validate.mjs';

const base = () =>
  structuredClone({
    manifest,
    site,
    works,
    reels,
    services,
    bestWorks,
    skills,
    i18n: { es, en, pt },
  });

const run = (content = base(), options = {}) =>
  validateContent({ content, library, fileExists: () => true, ...options });

test('el contenido actual no tiene errores', () => {
  assert.deepEqual(run().errors, []);
});

test('detecta email y enlace de teléfono inválidos', () => {
  const content = base();
  content.site.email = 'no-es-email';
  content.site.phoneHref = '58424';
  const { errors } = run(content);
  assert.ok(errors.some((error) => error.path === 'site.email'));
  assert.ok(errors.some((error) => error.path === 'site.phoneHref'));
});

test('detecta slug duplicado y categoría inexistente', () => {
  const content = base();
  content.works.items.push({ ...content.works.items[0] });
  content.works.items[1].cat = 'inexistente';
  const { errors } = run(content);
  assert.ok(errors.some((error) => error.path.includes('works.items') && /duplicado/i.test(error.message)));
  assert.ok(errors.some((error) => /categoría/i.test(error.message)));
});

test('detecta referencias a imágenes y reels inexistentes', () => {
  const content = base();
  content.works.items[0].slug = 'no-existe';
  content.reels[0].src = '/video/no-existe.mp4';
  const { errors } = run(content, {
    fileExists: (value) => value !== '/video/no-existe.mp4',
  });
  assert.ok(errors.some((error) => error.path === 'works.items[0].slug'));
  assert.ok(errors.some((error) => error.path === 'reels[0].src'));
});

test('detecta diccionarios con forma distinta y placeholders perdidos', () => {
  const content = base();
  delete content.i18n.en.hero.titleAria;
  content.i18n.en.work.count.other = 'photos';
  const { errors } = run(content);
  assert.ok(errors.some((error) => error.path === 'i18n.en.hero.titleAria'));
  assert.ok(errors.some((error) => error.path === 'i18n.en.work.count.other'));
});

test('avisa de traducciones pendientes sin bloquear', () => {
  const content = base();
  content.i18n.en.work.lead = content.i18n.es.work.lead;
  const { errors, warnings } = run(content);
  assert.equal(errors.length, 0);
  assert.ok(warnings.some((warning) => warning.path === 'i18n.en.work.lead'));
});
```

- [ ] **Step 2: Ejecuta la prueba para ver que falla**

Run: `node --test tests/content-validation.test.js`

Expected: FAIL con `ERR_MODULE_NOT_FOUND` para `validate.mjs`.

- [ ] **Step 3: Implementa `validate.mjs`**

```js
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HTTP = /^https?:\/\/\S+$/i;
const TEL = /^tel:\+?[0-9().\-\s]{6,}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LANGS = ['es', 'en', 'pt'];

function walk(value, path, output) {
  if (typeof value === 'string') {
    output.push([path, value]);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => walk(item, `${path}[${index}]`, output));
    return;
  }
  if (value && typeof value === 'object') {
    Object.entries(value).forEach(([key, item]) =>
      walk(item, path ? `${path}.${key}` : key, output)
    );
  }
}

function shape(value) {
  if (Array.isArray(value)) return value.map(shape);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value).sort().map((key) => [key, shape(value[key])])
    );
  }
  return typeof value;
}

function placeholders(value) {
  return [...String(value).matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
}

export function validateContent({ content, library, fileExists = () => true }) {
  const errors = [];
  const warnings = [];
  const fail = (path, message) => errors.push({ path, message });
  const warn = (path, message) => warnings.push({ path, message });
  const slugs = new Set((library.images ?? []).map((image) => image.slug));
  const { site, works, reels, services, bestWorks, skills, i18n } = content;

  if (content.manifest?.schemaVersion !== 1) fail('manifest.schemaVersion', 'Versión de esquema desconocida.');

  const requiredSite = ['name', 'initials', 'city', 'email', 'phoneLabel', 'phoneHref', 'whatsapp', 'whatsappLabel', 'instagram', 'instagramLabel'];
  requiredSite.forEach((key) => {
    if (typeof site?.[key] !== 'string' || !site[key].trim()) fail(`site.${key}`, 'Campo obligatorio.');
  });
  if (!EMAIL.test(site?.email ?? '')) fail('site.email', 'Email inválido.');
  if (!TEL.test(site?.phoneHref ?? '')) fail('site.phoneHref', 'Enlace tel: inválido.');
  ['whatsapp', 'instagram'].forEach((key) => {
    if (!HTTP.test(site?.[key] ?? '')) fail(`site.${key}`, 'URL http(s) inválida.');
  });
  LANGS.forEach((lang) => {
    if (!site?.cv?.[lang]) fail(`site.cv.${lang}`, 'Falta el CV.');
    if (!fileExists(site?.cv?.[lang])) fail(`site.cv.${lang}`, 'El PDF no existe en disco.');
  });
  if (!Array.isArray(site?.stats) || site.stats.length === 0) fail('site.stats', 'Añade al menos una cifra.');
  ['experience', 'projects', 'clients'].forEach((id) => {
    if (!site?.stats?.some((stat) => stat.id === id)) fail('site.stats', `Falta la cifra ${id}.`);
  });
  (site?.stats ?? []).forEach((stat, index) => {
    if (!Number.isFinite(stat.value) || stat.value < 0) fail(`site.stats[${index}].value`, 'Valor inválido.');
    if (typeof stat.suffix !== 'string') fail(`site.stats[${index}].suffix`, 'Sufijo inválido.');
  });

  const categoryIds = new Set((works?.categories ?? []).map((category) => category.id));
  if (!categoryIds.has('todo')) fail('works.categories', 'Falta la categoría "todo".');
  const workSlugs = new Set();
  (works?.items ?? []).forEach((item, index) => {
    const path = `works.items[${index}]`;
    if (!SLUG.test(item.slug)) fail(`${path}.slug`, 'Slug inválido.');
    if (workSlugs.has(item.slug)) fail(`${path}.slug`, `Slug duplicado: ${item.slug}.`);
    workSlugs.add(item.slug);
    if (!categoryIds.has(item.cat)) fail(`${path}.cat`, `Categoría inexistente: ${item.cat}.`);
    if (!slugs.has(item.slug)) fail(`${path}.slug`, `La imagen ${item.slug} no está en la biblioteca.`);
    if (!fileExists(`/img/works/${item.slug}-1000.webp`)) fail(`${path}.slug`, `Falta la variante de 1000 px de ${item.slug}.`);
    if (!i18n?.es?.worksAlts?.[item.slug]) fail(`i18n.es.worksAlts.${item.slug}`, 'Falta el alt en español.');
    ['en', 'pt'].forEach((lang) => {
      const alt = i18n?.[lang]?.worksAlts?.[item.slug];
      if (!alt) warn(`i18n.${lang}.worksAlts.${item.slug}`, 'Alt pendiente; se usará el español.');
      else if (alt === i18n.es.worksAlts[item.slug]) warn(`i18n.${lang}.worksAlts.${item.slug}`, 'Alt idéntico al español.');
    });
  });

  const reelIds = new Set();
  (reels ?? []).forEach((reel, index) => {
    const path = `reels[${index}]`;
    if (!SLUG.test(reel.id)) fail(`${path}.id`, 'Id inválido.');
    if (reelIds.has(reel.id)) fail(`${path}.id`, `Id duplicado: ${reel.id}.`);
    reelIds.add(reel.id);
    if (!fileExists(reel.src)) fail(`${path}.src`, 'El video no existe.');
    if (!fileExists(reel.poster)) fail(`${path}.poster`, 'El póster no existe.');
    if (!Number.isInteger(reel.version)) fail(`${path}.version`, 'Versión inválida.');
    ['es', 'en', 'pt'].forEach((lang) => {
      if (!i18n?.[lang]?.reels?.items?.[reel.id]) fail(`i18n.${lang}.reels.items.${reel.id}`, 'Falta el texto del reel.');
    });
  });

  const serviceIds = new Set();
  const usedImageSlugs = new Set(workSlugs);
  (services ?? []).forEach((service, index) => {
    const path = `services[${index}]`;
    if (!SLUG.test(service.id)) fail(`${path}.id`, 'Id inválido.');
    if (serviceIds.has(service.id)) fail(`${path}.id`, `Id duplicado: ${service.id}.`);
    serviceIds.add(service.id);
    if (!Array.isArray(service.media) || service.media.length === 0) fail(`${path}.media`, 'Añade al menos un medio.');
    (service.media ?? []).forEach((media, mediaIndex) => {
      const mediaPath = `${path}.media[${mediaIndex}]`;
      if (media.type === 'image') {
        usedImageSlugs.add(media.slug);
        if (!slugs.has(media.slug)) fail(`${mediaPath}.slug`, 'Imagen fuera de la biblioteca.');
        if (!fileExists(`/img/works/${media.slug}-1000.webp`)) fail(`${mediaPath}.slug`, 'Falta la variante de 1000 px.');
      }
      if (media.type === 'video') {
        if (!fileExists(media.src)) fail(`${mediaPath}.src`, 'El video no existe.');
        if (!fileExists(media.poster)) fail(`${mediaPath}.poster`, 'El póster no existe.');
      }
    });
    if (!i18n?.es?.services?.items?.[service.id]) fail(`i18n.es.services.items.${service.id}`, 'Falta el servicio.');
  });

  const caseIds = new Set();
  (bestWorks ?? []).forEach((item, index) => {
    const path = `bestWorks[${index}]`;
    if (!SLUG.test(item.id)) fail(`${path}.id`, 'Id inválido.');
    if (caseIds.has(item.id)) fail(`${path}.id`, `Id duplicado: ${item.id}.`);
    caseIds.add(item.id);
    usedImageSlugs.add(item.slug);
    if (!slugs.has(item.slug)) fail(`${path}.slug`, 'Imagen fuera de la biblioteca.');
    if (!fileExists(`/img/works/${item.slug}-1600.webp`)) fail(`${path}.slug`, 'Falta la variante de 1600 px.');
    if (!i18n?.es?.best?.items?.[item.id]) fail(`i18n.es.best.items.${item.id}`, 'Falta el caso.');
  });

  (library.images ?? []).forEach((image) => {
    if (!usedImageSlugs.has(image.slug)) {
      warn(`library.${image.slug}`, 'Imagen en la biblioteca sin usar.');
    }
    if ((image.size ?? 0) > 8 * 1024 * 1024) {
      warn(`library.${image.slug}`, 'La imagen original supera 8 MB; considera reducirla.');
    }
  });

  const toolIds = new Set();
  (skills?.tools ?? []).forEach((tool, index) => {
    const path = `skills.tools[${index}]`;
    if (!SLUG.test(tool.id)) fail(`${path}.id`, 'Id inválido.');
    if (toolIds.has(tool.id)) fail(`${path}.id`, `Id duplicado: ${tool.id}.`);
    toolIds.add(tool.id);
    if (![1, 2, 3].includes(tool.rank)) fail(`${path}.rank`, 'Nivel fuera de 1–3.');
    LANGS.forEach((lang) => {
      if (!i18n?.[lang]?.skills?.tools?.[tool.areaKey]?.area) fail(`i18n.${lang}.skills.tools.${tool.areaKey}`, 'Falta el área.');
    });
  });
  const softKeys = new Set();
  (skills?.softSkills ?? []).forEach((key) => {
    if (!SLUG.test(key)) fail(`skills.softSkills`, `Clave inválida: ${key}.`);
    if (softKeys.has(key)) fail(`skills.softSkills`, `Clave duplicada: ${key}.`);
    softKeys.add(key);
    LANGS.forEach((lang) => {
      if (!i18n?.[lang]?.skills?.soft?.[key]) fail(`i18n.${lang}.skills.soft.${key}`, 'Falta la soft skill.');
    });
  });

  const esStrings = [];
  walk(i18n?.es ?? {}, '', esStrings);
  LANGS.slice(1).forEach((lang) => {
    if (JSON.stringify(shape(i18n?.[lang])) !== JSON.stringify(shape(i18n?.es))) {
      fail(`i18n.${lang}`, 'La forma no coincide con español.');
    }
  });
  const readPath = (source, path) =>
    path
      .replace(/\[(\d+)\]/g, '.$1')
      .split('.')
      .reduce((node, key) => (node === null || node === undefined ? undefined : node[key]), source);
  esStrings.forEach(([path, value]) => {
    if (!value.trim()) fail(`i18n.es.${path}`, 'Texto vacío.');
    LANGS.slice(1).forEach((lang) => {
      const translated = readPath(i18n?.[lang], path);
      if (typeof translated !== 'string') {
        fail(`i18n.${lang}.${path}`, 'Falta la traducción.');
        return;
      }
      if (!translated.trim()) fail(`i18n.${lang}.${path}`, 'Texto vacío.');
      if (translated === value && value.trim().length > 12) warn(`i18n.${lang}.${path}`, 'Idéntico al español.');
      const expected = placeholders(value);
      if (expected.length && JSON.stringify(placeholders(translated)) !== JSON.stringify(expected)) {
        fail(`i18n.${lang}.${path}`, `Faltan placeholders: ${expected.join(', ')}.`);
      }
    });
  });

  LANGS.forEach((lang) => {
    const meta = i18n?.[lang]?.meta ?? {};
    if (typeof meta.title === 'string' && meta.title.length > 60) {
      warn(`i18n.${lang}.meta.title`, 'El título SEO supera 60 caracteres.');
    }
    if (typeof meta.description === 'string' && meta.description.length > 160) {
      warn(`i18n.${lang}.meta.description`, 'La descripción SEO supera 160 caracteres.');
    }
  });

  if (!fileExists('/img/portrait-1500.webp')) {
    fail('site.portrait', 'Falta el retrato del hero.');
  }

  return { errors, warnings };
}
```

Nota: `fileExists` recibe rutas públicas (`/img/...`, `/video/...`, `/cv/...`). En la Tarea 5 se conecta con el disco; en las pruebas se inyecta.

- [ ] **Step 4: Ejecuta la prueba y corrige**

Run: `node --test tests/content-validation.test.js`

Expected: PASS. Si el contenido real produce avisos, no son fallos; solo deben fallar los casos mutados.

- [ ] **Step 5: Checkpoint**

Run: `npm test`

Expected: todas las pruebas pasan. Anota en el ledger cuántos errores/avisos produce el contenido real.

---

### Task 4: Lectura, copias y escritura atómica

**Files:**
- Create: `scripts/studio/content.mjs`
- Test: `tests/content-store.test.js`

**Interfaces:**
- Consumes: `validateContent` de la Tarea 3; JSON de `content/`.
- Produces:
  - `hashValue(value)` → string sha256.
  - `readContent(root)` → `{ content, hashes, library }`.
  - `saveContent({ root, changes, baseHashes, now, fs, fileExists })` → `{ hashes, backupId }`; lanza `error.code = 'VALIDATION' | 'CONFLICT'`.
  - `listBackups(root)` → `[{ id, createdAt, files }]`.
  - `restoreBackup({ root, id })` → `{ restored }`.

- [ ] **Step 1: Escribe la prueba que falla**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, cp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readContent, saveContent, listBackups, restoreBackup } from '../scripts/studio/content.mjs';

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'dgv-store-'));
  await cp('content', join(root, 'content'), { recursive: true });
  await cp('assets/cv', join(root, 'assets', 'cv'), { recursive: true });
  await rm(join(root, 'content', '.backups'), { recursive: true, force: true });
  await rm(join(root, 'content', '.trash'), { recursive: true, force: true });
  return root;
}

const options = (root) => ({ root, fileExists: () => true });

test('readContent devuelve contenido, hashes y biblioteca', async () => {
  const root = await fixture();
  const { content, hashes, library } = await readContent(root);
  assert.equal(content.site.email, 'diegotvisuals@gmail.com');
  assert.equal(library.images.length, 92);
  assert.match(hashes['content/site.json'], /^[a-f0-9]{64}$/);
});

test('un cambio inválido no escribe ni crea copia', async () => {
  const root = await fixture();
  const { hashes } = await readContent(root);
  await assert.rejects(
    () => saveContent({
      ...options(root),
      changes: { site: { email: 'roto' } },
      baseHashes: hashes,
    }),
    (error) => error.code === 'VALIDATION'
  );
  const site = JSON.parse(await readFile(join(root, 'content', 'site.json'), 'utf8'));
  assert.equal(site.email, 'diegotvisuals@gmail.com');
  assert.deepEqual(await listBackups(root), []);
});

test('un cambio válido escribe, copia y devuelve hashes nuevos', async () => {
  const root = await fixture();
  const before = await readContent(root);
  const site = { ...before.content.site, email: 'nuevo@ejemplo.com' };
  const result = await saveContent({
    ...options(root),
    changes: { site },
    baseHashes: before.hashes,
  });

  const saved = JSON.parse(await readFile(join(root, 'content', 'site.json'), 'utf8'));
  assert.equal(saved.email, 'nuevo@ejemplo.com');
  assert.notEqual(result.hashes['content/site.json'], before.hashes['content/site.json']);

  const backups = await listBackups(root);
  assert.equal(backups.length, 1);
  const old = JSON.parse(await readFile(join(root, 'content', '.backups', backups[0].id, 'content', 'site.json'), 'utf8'));
  assert.equal(old.email, 'diegotvisuals@gmail.com');
});

test('detecta conflicto si el archivo cambió por fuera', async () => {
  const root = await fixture();
  const before = await readContent(root);
  const path = join(root, 'content', 'site.json');
  const external = JSON.parse(await readFile(path, 'utf8'));
  external.email = 'externo@ejemplo.com';
  await writeFile(path, JSON.stringify(external, null, 2));

  await assert.rejects(
    () => saveContent({
      ...options(root),
      changes: { site: { ...before.content.site, email: 'propio@ejemplo.com' } },
      baseHashes: before.hashes,
    }),
    (error) => error.code === 'CONFLICT'
  );
  const site = JSON.parse(await readFile(path, 'utf8'));
  assert.equal(site.email, 'externo@ejemplo.com');
});

test('restaura una copia completa', async () => {
  const root = await fixture();
  const before = await readContent(root);
  await saveContent({
    ...options(root),
    changes: { site: { ...before.content.site, email: 'nuevo@ejemplo.com' } },
    baseHashes: before.hashes,
  });
  const [backup] = await listBackups(root);
  await restoreBackup({ root, id: backup.id });
  const site = JSON.parse(await readFile(join(root, 'content', 'site.json'), 'utf8'));
  assert.equal(site.email, 'diegotvisuals@gmail.com');
});
```

- [ ] **Step 2: Ejecuta la prueba para ver que falla**

Run: `node --test tests/content-store.test.js`

Expected: FAIL con `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: Implementa `content.mjs`**

```js
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { validateContent } from './validate.mjs';
import { timestamp } from './paths.mjs';

const FILES = {
  site: 'content/site.json',
  works: 'content/works.json',
  reels: 'content/reels.json',
  services: 'content/services.json',
  bestWorks: 'content/best-works.json',
  skills: 'content/skills.json',
};
const LANGS = ['es', 'en', 'pt'];
const MAX_BACKUPS = 50;

const fsDefault = { copyFile, mkdir, readFile, readdir, rename, rm, stat, writeFile };

export function hashValue(value) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

async function readJson(file, fallback) {
  try {
    const text = await fsDefault.readFile(file, 'utf8');
    return JSON.parse(text);
  } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw Object.assign(new Error(`JSON inválido en ${file}.`), {
      code: 'INVALID_JSON',
      status: 500,
    });
  }
}

export async function readContent(root) {
  const content = {
    manifest: await readJson(join(root, 'content/manifest.json'), {}),
    site: await readJson(join(root, 'content/site.json'), {}),
    works: await readJson(join(root, 'content/works.json'), {}),
    reels: await readJson(join(root, 'content/reels.json'), []),
    services: await readJson(join(root, 'content/services.json'), []),
    bestWorks: await readJson(join(root, 'content/best-works.json'), []),
    skills: await readJson(join(root, 'content/skills.json'), {}),
    i18n: {},
  };
  for (const lang of LANGS) {
    content.i18n[lang] = await readJson(join(root, `content/i18n/${lang}.json`), {});
  }
  const library = await readJson(join(root, 'content/library.json'), { images: [] });

  const hashes = {};
  for (const file of Object.values(FILES)) {
    hashes[file] = hashValue(await readJson(join(root, file), {}));
  }
  for (const lang of LANGS) {
    const file = `content/i18n/${lang}.json`;
    hashes[file] = hashValue(await readJson(join(root, file), {}));
  }
  return { content, hashes, library };
}

function flattenChanges(changes) {
  const files = {};
  Object.entries(changes).forEach(([key, value]) => {
    if (key === 'i18n') {
      LANGS.forEach((lang) => {
        files[`content/i18n/${lang}.json`] = value[lang];
      });
      return;
    }
    if (!FILES[key]) throw new Error(`Colección desconocida: ${key}`);
    files[FILES[key]] = value;
  });
  return files;
}

export async function saveContent({
  root,
  changes,
  baseHashes,
  now = new Date(),
  fs = fsDefault,
  fileExists = () => true,
}) {
  const current = await readContent(root);
  const merged = structuredClone(current.content);
  for (const [key, value] of Object.entries(changes)) {
    merged[key] = value;
  }

  const { errors } = validateContent({ content: merged, library: current.library, fileExists });
  if (errors.length) {
    const error = new Error('Contenido inválido.');
    error.code = 'VALIDATION';
    error.errors = errors;
    throw error;
  }

  const files = flattenChanges(changes);
  for (const [file, value] of Object.entries(files)) {
    if (baseHashes?.[file] && baseHashes[file] !== current.hashes[file]) {
      const error = new Error(`El archivo ${file} cambió por fuera.`);
      error.code = 'CONFLICT';
      error.file = file;
      throw error;
    }
    if (baseHashes?.[file] === undefined) {
      const error = new Error(`Falta el hash base de ${file}.`);
      error.code = 'CONFLICT';
      error.file = file;
      throw error;
    }
  }

  let id = timestamp(now);
  let backupDir = join(root, 'content', '.backups', id);
  let attempt = 2;
  while (await fs.stat(backupDir).then(() => true, () => false)) {
    id = `${timestamp(now)}-${attempt++}`;
    backupDir = join(root, 'content', '.backups', id);
  }
  const manifest = { id, createdAt: now.toISOString(), files: Object.keys(files) };
  for (const file of Object.keys(files)) {
    const target = join(backupDir, file);
    await fs.mkdir(dirname(target), { recursive: true });
    await fs.copyFile(join(root, file), target);
  }
  await fs.mkdir(backupDir, { recursive: true });
  await fs.writeFile(join(backupDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

  // Conserva solo las 50 copias más recientes (orden cronológico por id).
  const backupRoot = join(root, 'content', '.backups');
  const existing = (await fs.readdir(backupRoot)).sort();
  for (const old of existing.slice(0, Math.max(0, existing.length - MAX_BACKUPS))) {
    await fs.rm(join(backupRoot, old), { recursive: true, force: true });
  }

  const temps = [];
  try {
    for (const [file, value] of Object.entries(files)) {
      const temp = `${join(root, file)}.tmp-${process.pid}-${temps.length}`;
      await fs.writeFile(temp, JSON.stringify(value, null, 2));
      temps.push([temp, join(root, file)]);
    }
    for (const [temp, target] of temps) {
      await fs.rename(temp, target);
    }
  } catch (cause) {
    for (const [temp, target] of temps) {
      await fs.rm(temp, { force: true });
      const backup = join(backupDir, target.slice(root.length + 1));
      try {
        await fs.copyFile(backup, target);
      } catch {}
    }
    throw cause;
  }

  const hashes = {};
  for (const file of Object.keys(files)) {
    hashes[file] = hashValue(JSON.parse(await fs.readFile(join(root, file), 'utf8')));
  }
  return { hashes, backupId: id };
}

export async function listBackups(root) {
  const dir = join(root, 'content', '.backups');
  try {
    const entries = await readdir(dir);
    const backups = [];
    for (const id of entries) {
      try {
        const manifest = JSON.parse(await readFile(join(dir, id, 'manifest.json'), 'utf8'));
        backups.push(manifest);
      } catch {}
    }
    return backups.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function restoreBackup({ root, id }) {
  const dir = join(root, 'content', '.backups', id);
  const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
  for (const file of manifest.files) {
    await copyFile(join(dir, file), join(root, file));
  }
  return { restored: manifest.files };
}
```

- [ ] **Step 4: Ejecuta la prueba y corrige**

Run: `node --test tests/content-store.test.js`

Expected: PASS. Revisa que `readContent` no duplique la lectura de i18n (el bucle `forEach` con `async` es solo una ayuda; el `for` posterior es el que cuenta).

- [ ] **Step 5: Checkpoint**

Run: `npm test`

Expected: todas las pruebas pasan. Anota el tamaño de una copia y que no queden archivos `.tmp-*` en `content/`.

---

### Task 5: Servidor local y API de contenido

**Files:**
- Create: `scripts/studio/server.mjs`
- Create: `scripts/studio.mjs`
- Create: `studio/index.html` (mínimo)
- Test: `tests/studio-server.test.js`
- Modify: `package.json` (script `studio`)

**Interfaces:**
- Consumes: `readContent`, `saveContent`, `validateContent` y `paths`.
- Produces: `startStudioServer({ root, port, host, middleware, deps })` → `{ server, url, close }`; rutas `GET/PUT /api/content`; `scripts/studio.mjs` arranca Vite + API.

- [ ] **Step 1: Escribe la prueba que falla**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, cp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startStudioServer } from '../scripts/studio/server.mjs';

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'dgv-server-'));
  await cp('content', join(root, 'content'), { recursive: true });
  await cp('assets/cv', join(root, 'assets', 'cv'), { recursive: true });
  return root;
}

test('sirve contenido, guarda y rechaza orígenes externos', async () => {
  const root = await fixture();
  const studio = await startStudioServer({
    root,
    port: 0,
    middleware: (req, res) => res.end('site'),
    deps: { fileExists: () => true },
  });
  const base = `http://127.0.0.1:${studio.server.address().port}`;

  try {
    const response = await fetch(`${base}/api/content`);
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.content.site.email, 'diegotvisuals@gmail.com');
    assert.equal(payload.library.images.length, 92);

    const saved = await fetch(`${base}/api/content`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        changes: { site: { ...payload.content.site, email: 'nuevo@ejemplo.com' } },
        baseHashes: payload.hashes,
      }),
    });
    assert.equal(saved.status, 200);
    const result = await saved.json();
    assert.ok(result.hashes['content/site.json']);

    const invalid = await fetch(`${base}/api/content`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ changes: { site: { ...payload.content.site, email: 'roto' } }, baseHashes: result.hashes }),
    });
    assert.equal(invalid.status, 422);

    const evil = await fetch(`${base}/api/content`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', origin: 'http://evil.example' },
      body: '{}',
    });
    assert.equal(evil.status, 403);

    assert.equal(studio.server.address().address, '127.0.0.1');
  } finally {
    await studio.close();
  }
});
```

- [ ] **Step 2: Ejecuta la prueba para ver que falla**

Run: `node --test tests/studio-server.test.js`

Expected: FAIL con `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: Implementa `server.mjs`**

```js
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { readContent, saveContent } from './content.mjs';

const MAX_JSON = 2 * 1024 * 1024;

function isLocalOrigin(origin) {
  if (!origin) return true;
  try {
    const url = new URL(origin);
    return ['127.0.0.1', 'localhost', '::1'].includes(url.hostname);
  } catch {
    return false;
  }
}

function send(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(data),
    'cache-control': 'no-store',
  });
  res.end(data);
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_JSON) throw Object.assign(new Error('Cuerpo demasiado grande.'), { status: 413 });
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw Object.assign(new Error('JSON inválido.'), { status: 400 });
  }
}

function fileExistsFor(root) {
  return (publicPath) => {
    if (!publicPath || !publicPath.startsWith('/')) return false;
    if (publicPath.startsWith('/cv/')) return existsSync(join(root, 'assets', publicPath));
    if (publicPath.startsWith('/img/')) return existsSync(join(root, 'assets', publicPath));
    if (publicPath.startsWith('/video/')) return existsSync(join(root, 'assets', publicPath));
    return false;
  };
}

export async function startStudioServer({
  root,
  port = 4317,
  host = '127.0.0.1',
  middleware = (req, res) => res.end(''),
  deps = {},
}) {
  const fileExists = deps.fileExists ?? fileExistsFor(root);
  let chain = Promise.resolve();
  const serialize = (task) => {
    const next = chain.then(task, task);
    chain = next.catch(() => {});
    return next;
  };

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host ?? 'localhost'}`);

    if (url.pathname.startsWith('/api/')) {
      if (!isLocalOrigin(req.headers.origin)) return send(res, 403, { error: 'Origen no permitido.' });

      try {
        return await serialize(async () => {
          if (url.pathname === '/api/content' && req.method === 'GET') {
            const { content, hashes, library } = await readContent(root);
            return send(res, 200, { content, hashes, library });
          }

          if (url.pathname === '/api/content' && req.method === 'PUT') {
            const body = await readJsonBody(req);
            const result = await saveContent({
              root,
              changes: body.changes ?? {},
              baseHashes: body.baseHashes ?? {},
              fileExists,
            });
            return send(res, 200, result);
          }

          return send(res, 404, { error: 'Ruta no encontrada.' });
        });
      } catch (error) {
        const status = error.code === 'VALIDATION' ? 422 : error.code === 'CONFLICT' ? 409 : error.status ?? 500;
        return send(res, status, {
          error: error.message,
          code: error.code,
          errors: error.errors,
        });
      }
    }

    return middleware(req, res, () => send(res, 404, { error: 'No encontrado.' }));
  });

  const listen = (candidate) =>
    new Promise((resolveListen, reject) => {
      const onError = (error) => {
        server.off('listening', onListening);
        reject(error);
      };
      const onListening = () => {
        server.off('error', onError);
        resolveListen();
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(candidate, host);
    });

  let actualPort = port;
  for (const candidate of [port, 4318, 4319]) {
    try {
      await listen(candidate);
      // Con port 0 el sistema asigna uno libre; se lee el real del socket.
      const address = server.address();
      actualPort = typeof address === 'object' && address ? address.port : candidate;
      break;
    } catch (error) {
      if (error.code !== 'EADDRINUSE') throw error;
    }
  }
  if (!server.listening) throw new Error('No hay puerto libre para el estudio.');

  return {
    server,
    url: `http://${host}:${actualPort}`,
    close: () => new Promise((resolveClose) => server.close(resolveClose)),
  };
}
```

Todas las rutas de la API que se añaden en las tareas siguientes van **dentro** del callback de `serialize`, para que un guardado y una operación de medios no se solapen.

- [ ] **Step 4: Crea el arranque y el HTML mínimo**

`scripts/studio.mjs`:

```js
import { createServer as createViteServer } from 'vite';
import { execFile } from 'node:child_process';
import { startStudioServer } from './studio/server.mjs';

const vite = await createViteServer({
  server: { middlewareMode: true, hmr: false },
  appType: 'spa',
});

const studio = await startStudioServer({
  root: process.cwd(),
  port: Number(process.env.STUDIO_PORT ?? 4317),
  middleware: vite.middlewares,
});

console.log(`\n  Estudio: ${studio.url}/studio/\n`);
if (process.platform === 'win32') {
  execFile('cmd', ['/c', 'start', '', `${studio.url}/studio/`]);
}

async function shutdown() {
  await studio.close();
  await vite.close();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
```

`studio/index.html` mínimo:

```html
<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Estudio — DIEGOTVISUALS</title>
  </head>
  <body>
    <main id="app">
      <p>Cargando estudio…</p>
    </main>
    <script type="module" src="/studio/studio.js"></script>
  </body>
</html>
```

`studio/studio.js` mínimo:

```js
const app = document.querySelector('#app');
const response = await fetch('/api/content');
const { content } = await response.json();
app.innerHTML = `<h1>Estudio</h1><p>${content.site.name}</p>`;
```

`package.json`:

```json
"studio": "node scripts/studio.mjs"
```

- [ ] **Step 5: Ejecuta las pruebas**

Run: `node --test tests/studio-server.test.js`

Expected: PASS.

- [ ] **Step 6: Checkpoint manual**

Run: `npm run studio`

Expected: abre `http://127.0.0.1:4317/studio/` y muestra “Estudio” y `DIEGOTVISUALS`. Si el puerto está ocupado, usa 4318. Detén con Ctrl+C.

- [ ] **Step 7: Checkpoint**

Run: `npm test`

Expected: todas las pruebas pasan. Anota en el ledger la URL y que el servidor no responde desde la IP de red (solo localhost).

---

### Task 6: Shell del estudio, estado y campos

**Files:**
- Modify: `studio/index.html`
- Create: `studio/studio.css`
- Create: `studio/studio.js`
- Create: `studio/state.js`
- Create: `studio/api.js`
- Create: `studio/fields.js`
- Create: `studio/panels/index.js`
- Create: `studio/panels/stub.js`
- Create: `studio/panels/work.js` (stub inicial)
- Create: `tests/studio-state.test.js`

**Interfaces:**
- Consumes: `GET/PUT /api/content`.
- Produces: `createStore(initial)`, `moveItem`, `splitTitle`, `composeTitle`, `coverage`; `api.load()`, `api.save(contentChanges, baseHashes)`; `mountPanel(id, root, ctx)` con `ctx = { store, library, api, save, refreshPreview, toast }`.

- [ ] **Step 1: Escribe las pruebas puras**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, moveItem, splitTitle, composeTitle, coverage } from '../studio/state.js';

test('el store guarda, deshace y rehace', () => {
  const store = createStore({ site: { email: 'a' } });
  store.update('site', (site) => { site.email = 'b'; });
  assert.equal(store.get().site.email, 'b');
  assert.equal(store.dirty(), true);
  store.undo();
  assert.equal(store.get().site.email, 'a');
  store.redo();
  assert.equal(store.get().site.email, 'b');
  store.markSaved();
  assert.equal(store.dirty(), false);
  assert.deepEqual(store.dirtyKeys(), []);
});

test('updateMany marca varias colecciones como sucias', () => {
  const store = createStore({
    manifest: { schemaVersion: 1 },
    works: { items: [] },
    i18n: { es: {} },
  });
  store.updateMany(['works', 'i18n'], (state) => {
    state.works.items.push({ slug: 'a' });
    state.i18n.es.a = 'A';
  });
  assert.deepEqual(store.dirtyKeys().sort(), ['i18n', 'works']);
  assert.equal(store.changes().works.items.length, 1);
  store.undo();
  assert.equal(store.get().works.items.length, 0);
  // manifest no se puede guardar: undo no debe marcarlo como cambio.
  assert.equal('manifest' in store.changes(), false);
});

test('moveItem reordena sin mutar el original', () => {
  const list = ['a', 'b', 'c'];
  assert.deepEqual(moveItem(list, 0, 2), ['b', 'c', 'a']);
  assert.deepEqual(list, ['a', 'b', 'c']);
});

test('splitTitle y composeTitle hacen round-trip', () => {
  const html = 'Trabajo que habla<br /><em>por sí solo</em>';
  const parts = splitTitle(html);
  assert.deepEqual(parts, { line1: 'Trabajo que habla', line2: 'por sí solo' });
  assert.equal(composeTitle(parts.line1, parts.line2), html);
});

test('coverage cuenta traducidos y pendientes', () => {
  const i18n = {
    es: { a: 'Hola', b: 'Mundo', c: { d: 'Texto' } },
    en: { a: 'Hello', b: 'Mundo', c: { d: '' } },
    pt: { a: 'Olá', b: 'Mundo', c: { d: 'Texto' } },
  };
  const result = coverage(i18n);
  assert.equal(result.es.total, 3);
  assert.equal(result.es.translated, 3);
  assert.equal(result.en.translated, 1);
  assert.equal(result.en.pending, 2);
  assert.equal(result.pt.pending, 2);
});
```

- [ ] **Step 2: Ejecuta la prueba para ver que falla**

Run: `node --test tests/studio-state.test.js`

Expected: FAIL con `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: Implementa `state.js`**

```js
const TRACKED = new Set(['site', 'works', 'reels', 'services', 'bestWorks', 'skills', 'i18n']);

export function createStore(initial, { historyLimit = 50 } = {}) {
  let state = structuredClone(initial);
  let saved = structuredClone(initial);
  let undoStack = [];
  let redoStack = [];
  const dirty = new Set();
  const listeners = new Set();
  const snapshot = () => structuredClone(state);
  const notify = () => listeners.forEach((listener) => listener(state));
  const syncDirtyFromSaved = () => {
    dirty.clear();
    TRACKED.forEach((key) => {
      if (JSON.stringify(state[key]) !== JSON.stringify(saved[key])) dirty.add(key);
    });
  };

  return {
    get: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    update(key, mutator, { history = true } = {}) {
      if (!TRACKED.has(key)) throw new Error(`Colección no editable: ${key}`);
      const before = snapshot();
      mutator(state[key]);
      if (history) {
        undoStack.push(before);
        if (undoStack.length > historyLimit) undoStack.shift();
        redoStack = [];
      }
      dirty.add(key);
      notify();
    },
    updateMany(keys, mutator, { history = true } = {}) {
      const editable = keys.filter((key) => TRACKED.has(key));
      const before = snapshot();
      mutator(state);
      if (history) {
        undoStack.push(before);
        if (undoStack.length > historyLimit) undoStack.shift();
        redoStack = [];
      }
      editable.forEach((key) => dirty.add(key));
      notify();
    },
    undo() {
      const previous = undoStack.pop();
      if (!previous) return;
      redoStack.push(snapshot());
      state = previous;
      syncDirtyFromSaved();
      notify();
    },
    redo() {
      const next = redoStack.pop();
      if (!next) return;
      undoStack.push(snapshot());
      state = next;
      syncDirtyFromSaved();
      notify();
    },
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
    dirty: () => dirty.size > 0,
    dirtyKeys: () => [...dirty],
    changes: () =>
      Object.fromEntries(
        [...dirty].filter((key) => TRACKED.has(key)).map((key) => [key, state[key]])
      ),
    markSaved() {
      saved = snapshot();
      dirty.clear();
      notify();
    },
    isSavedAs: (value) => JSON.stringify(value) === JSON.stringify(saved),
  };
}

export function moveItem(list, from, to) {
  const next = [...list];
  if (from === to || from < 0 || to < 0 || from >= next.length || to >= next.length) return next;
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function splitTitle(html) {
  const match = String(html).match(/^(.*?)(?:<br\s*\/?>)?\s*<em>(.*?)<\/em>$/s);
  if (!match) return { line1: String(html), line2: '' };
  return { line1: match[1].trim(), line2: match[2].trim() };
}

export function composeTitle(line1, line2) {
  const escape = (value) =>
    String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  const first = escape(line1).trim();
  const second = escape(line2).trim();
  return second ? `${first}<br /><em>${second}</em>` : first;
}

export function coverage(i18n) {
  const flatten = (value, path = '') => {
    if (typeof value === 'string') return [[path, value]];
    if (Array.isArray(value)) {
      return value.flatMap((item, index) => flatten(item, `${path}[${index}]`));
    }
    if (value && typeof value === 'object') {
      return Object.entries(value).flatMap(([key, item]) =>
        flatten(item, path ? `${path}.${key}` : key)
      );
    }
    return [];
  };

  const base = flatten(i18n.es);
  return Object.fromEntries(
    ['es', 'en', 'pt'].map((lang) => {
      const dictionary = new Map(flatten(i18n[lang]));
      let translated = 0;
      let pending = 0;
      base.forEach(([key, value]) => {
        if (typeof value !== 'string') return;
        const other = dictionary.get(key);
        if (typeof other !== 'string' || !other.trim() || other === value) pending += 1;
        else translated += 1;
      });
      const total = translated + pending;
      // Español es la fuente: no se cuenta como pendiente.
      return [lang, lang === 'es' ? { total, translated: total, pending: 0 } : { total, translated, pending }];
    })
  );
}
```

- [ ] **Step 4: Implementa el cliente API**

```js
async function request(url, options = {}) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error ?? `Error ${response.status}`);
    error.status = response.status;
    error.code = data.code;
    error.errors = data.errors;
    throw error;
  }
  return data;
}

export const api = {
  load: () => request('/api/content'),
  save: (changes, baseHashes) =>
    request('/api/content', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ changes, baseHashes }),
    }),
  uploadImage(file) {
    return request('/api/upload?kind=image', {
      method: 'POST',
      headers: { 'x-filename': encodeURIComponent(file.name) },
      body: file,
    });
  },
  deleteLibrary: (slug) =>
    request('/api/library/delete', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slug }),
    }),
};
```

- [ ] **Step 5: Crea el shell HTML y el CSS**

`studio/index.html`:

```html
<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Estudio — DIEGOTVISUALS</title>
    <link rel="stylesheet" href="/studio/studio.css" />
  </head>
  <body>
    <div class="studio">
      <header class="bar">
        <strong>DIEGOTVISUALS · Estudio</strong>
        <span class="status" id="status">Limpio</span>
        <div class="bar__actions">
          <button id="undo" type="button" title="Deshacer (Ctrl+Z)">Deshacer</button>
          <button id="redo" type="button" title="Rehacer (Ctrl+Shift+Z)">Rehacer</button>
          <button id="save" class="primary" type="button">Guardar</button>
          <button id="check" type="button" disabled>Revisar</button>
          <button id="build" type="button" disabled>Generar ZIP</button>
        </div>
      </header>
      <nav class="nav" id="nav" aria-label="Secciones del estudio"></nav>
      <main class="panel" id="panel"></main>
      <aside class="preview" id="preview">
        <div class="preview__bar">
          <span>Vista previa</span>
          <div>
            <button id="reload-preview" type="button">Recargar</button>
            <button id="toggle-preview" type="button">Ocultar</button>
          </div>
        </div>
        <iframe id="preview-frame" src="/" title="Vista previa del sitio"></iframe>
      </aside>
    </div>
    <div id="toast" role="status" aria-live="polite"></div>
    <script type="module" src="/studio/studio.js"></script>
  </body>
</html>
```

`studio/studio.css` (resumen funcional; el resto es refinamiento):

```css
:root { --bg: #111; --panel: #181818; --line: #2c2c2c; --text: #ece7dc; --muted: #9a9488; --accent: #d7c9a7; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font: 14px/1.5 system-ui, sans-serif; }
.studio { display: grid; grid-template-columns: 230px minmax(420px, 1fr) minmax(320px, 38vw); grid-template-rows: 56px 1fr; height: 100vh; }
.bar { grid-column: 1 / -1; display: flex; align-items: center; gap: 16px; padding: 0 18px; border-bottom: 1px solid var(--line); background: #0d0d0d; }
.bar__actions { margin-left: auto; display: flex; gap: 8px; }
button { background: #222; color: var(--text); border: 1px solid var(--line); border-radius: 6px; padding: 7px 11px; cursor: pointer; }
button:disabled { opacity: .45; cursor: default; }
button:focus-visible, input:focus-visible, textarea:focus-visible, select:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
button.primary { background: var(--accent); color: #111; border-color: var(--accent); font-weight: 600; }
.nav { border-right: 1px solid var(--line); padding: 12px; display: flex; flex-direction: column; gap: 4px; overflow: auto; }
.nav button { text-align: left; background: transparent; border-color: transparent; }
.nav button.is-active { background: #242424; border-color: var(--line); }
.nav button.is-dirty::after { content: ' •'; color: var(--accent); }
.panel { padding: 22px; overflow: auto; }
.preview { border-left: 1px solid var(--line); display: flex; flex-direction: column; min-width: 0; }
.preview[hidden] { display: none; }
.preview iframe { flex: 1; width: 100%; border: 0; background: #fff; }
.status { color: var(--muted); font-size: 12px; }
#toast { position: fixed; bottom: 18px; left: 50%; transform: translateX(-50%); background: #f3e9d2; color: #111; padding: 10px 16px; border-radius: 8px; opacity: 0; pointer-events: none; transition: opacity .2s; z-index: 20; }
#toast.is-visible { opacity: 1; }
@media (max-width: 1100px) { .studio { grid-template-columns: 200px 1fr; } .preview { position: fixed; inset: 56px 0 0 200px; z-index: 5; } }
```

- [ ] **Step 6: Implementa el arranque del panel**

`studio/studio.js`:

```js
import { createStore } from './state.js';
import { api } from './api.js';
import { panels } from './panels/index.js';

const loaded = await api.load().catch((error) => {
  document.body.textContent = `No se pudo abrir el estudio: ${error.message}`;
  throw error;
});
const store = createStore(loaded.content);
let hashes = loaded.hashes;
const panelRoot = document.querySelector('#panel');
const nav = document.querySelector('#nav');
const status = document.querySelector('#status');
const undoButton = document.querySelector('#undo');
const redoButton = document.querySelector('#redo');
const saveButton = document.querySelector('#save');
const frame = document.querySelector('#preview-frame');

function toast(message) {
  const node = document.querySelector('#toast');
  node.textContent = message;
  node.classList.add('is-visible');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => node.classList.remove('is-visible'), 2600);
}

function refreshPreview() {
  frame.contentWindow?.location.reload();
}

function renderStatus() {
  status.textContent = store.dirty() ? 'Cambios sin guardar' : 'Limpio';
  undoButton.disabled = !store.canUndo();
  redoButton.disabled = !store.canRedo();
  const dirtyKeys = new Set(store.dirtyKeys());
  [...nav.children].forEach((button) => {
    const keys = (button.dataset.keys ?? '').split(',').filter(Boolean);
    button.classList.toggle('is-dirty', keys.some((key) => dirtyKeys.has(key)));
  });
}

function registerImage(entry) {
  if (!entry) return;
  if (!loaded.library.images.some((image) => image.slug === entry.slug)) {
    loaded.library.images.push(entry);
  }
}

function unregisterImage(slug) {
  loaded.library.images = loaded.library.images.filter((image) => image.slug !== slug);
}

const ctx = { store, library: loaded.library, api, save, refreshPreview, toast, registerImage, unregisterImage };

async function save({ force = false } = {}) {
  // Vuelca el campo activo antes de guardar (el input tiene debounce).
  document.activeElement?.dispatchEvent?.(new Event('change', { bubbles: true }));
  if (!store.dirty()) return toast('No hay cambios.');
  saveButton.disabled = true;
  try {
    const result = await api.save(store.changes(), hashes);
    hashes = { ...hashes, ...result.hashes };
    store.markSaved();
    refreshPreview();
    toast('Guardado.');
  } catch (error) {
    if (error.code === 'CONFLICT') {
      if (!force && confirm(`El archivo ${error.file ?? ''} cambió por fuera. ¿Sobrescribir con tus cambios?`)) {
        const fresh = await api.load();
        hashes = fresh.hashes;
        saveButton.disabled = false;
        return save({ force: true });
      }
      toast('Guardado cancelado. Recarga el estudio para ver los cambios externos.');
    } else if (error.code === 'VALIDATION') {
      toast(`Revisa ${error.errors?.[0]?.path ?? 'el contenido'}: ${error.errors?.[0]?.message ?? ''}`);
    } else {
      toast(error.message);
    }
  } finally {
    saveButton.disabled = false;
    renderStatus();
  }
}

function openPanel(id) {
  [...nav.children].forEach((button) => button.classList.toggle('is-active', button.dataset.panel === id));
  panelRoot.innerHTML = '';
  panels[id].mount(panelRoot, ctx);
}

Object.entries(panels).forEach(([id, panel]) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.panel = id;
  button.dataset.keys = (panel.keys ?? []).join(',');
  button.textContent = panel.label;
  button.addEventListener('click', () => openPanel(id));
  nav.append(button);
});

undoButton.addEventListener('click', () => { store.undo(); openPanel(currentPanel); renderStatus(); });
redoButton.addEventListener('click', () => { store.redo(); openPanel(currentPanel); renderStatus(); });
saveButton.addEventListener('click', () => save());
document.querySelector('#reload-preview').addEventListener('click', refreshPreview);
document.querySelector('#toggle-preview').addEventListener('click', () => {
  const preview = document.querySelector('#preview');
  preview.hidden = !preview.hidden;
});
document.addEventListener('keydown', (event) => {
  if (!(event.ctrlKey || event.metaKey)) return;
  if (event.key.toLowerCase() === 's') { event.preventDefault(); save(); }
  if (event.key.toLowerCase() === 'z') {
    const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName) || event.target.isContentEditable;
    if (typing) return; // deja el deshacer nativo del campo
    event.preventDefault();
    event.shiftKey ? store.redo() : store.undo();
    openPanel(currentPanel);
    renderStatus();
  }
});
window.addEventListener('beforeunload', (event) => {
  if (store.dirty()) event.preventDefault();
});
store.subscribe(renderStatus);

let currentPanel = 'inicio';
openPanel(currentPanel);
renderStatus();
```

`studio/panels/stub.js`:

```js
export function stub(label, keys = []) {
  return {
    label,
    keys,
    mount(root) {
      root.innerHTML = `<h2>${label}</h2><p>En construcción.</p>`;
    },
  };
}
```

`studio/panels/work.js`:

```js
import { stub } from './stub.js';

export default stub('Trabajo', ['works', 'i18n']);
```

`studio/panels/index.js`:

```js
import work from './work.js';
import { stub } from './stub.js';

export const panels = {
  inicio: stub('Inicio', ['site', 'i18n']),
  trabajo: work,
  reels: stub('Reels', ['reels', 'i18n']),
  servicios: stub('Servicios', ['services', 'i18n']),
  mejores: stub('Mejores', ['bestWorks', 'i18n']),
  skills: stub('Skills', ['skills', 'i18n']),
  about: stub('Sobre mí', ['site', 'i18n']),
  contacto: stub('Contacto', ['site', 'i18n']),
  cv: stub('CV', ['site']),
  biblioteca: stub('Biblioteca', []),
  ajustes: stub('Ajustes', []),
};
```

Cada panel exporta `{ label, keys, mount }`. `keys` son las colecciones que ensucian su indicador en la barra lateral: Trabajo `['works','i18n']`, Reels `['reels','i18n']`, Servicios `['services','i18n']`, Mejores `['bestWorks','i18n']`, Skills `['skills','i18n']`, Inicio/Sobre mí/Contacto `['site','i18n']`, CV `['site']`, Biblioteca y Ajustes `[]`.

Cada panel edita también los textos de cabecera de su sección (`<sección>.eyebrow`, `<sección>.titleHtml`, `<sección>.lead`) cuando existan. No edita las claves aria ni las plantillas fijas de las restricciones globales.

- [ ] **Step 7: Ejecuta las pruebas y el checkpoint**

Run: `node --test tests/studio-state.test.js`

Expected: PASS.

Run: `npm run studio` y abre `/studio/`.

Expected: barra, navegación, panel “En construcción”, vista previa del sitio, Guardar deshabilitado sin cambios. Editar desde la consola no es necesario; el checkpoint real llega en la Tarea 7.

- [ ] **Step 8: Checkpoint**

Run: `npm test`

Expected: todas las pruebas pasan.

---

### Task 7: Panel Trabajo, operaciones de galería y subida de imágenes

**Files:**
- Create: `scripts/studio/ffmpeg.mjs`
- Create: `scripts/studio/media.mjs`
- Create: `studio/ops.js`
- Create: `tests/studio-ops.test.js`
- Create: `tests/studio-media.test.js`
- Modify: `scripts/optimize-images.mjs` (usar `ffmpeg.mjs`)
- Modify: `scripts/studio/server.mjs` (ruta de subida)
- Modify: `studio/panels/work.js` (panel real)
- Modify: `studio/panels/index.js`

**Interfaces:**
- Consumes: `syncLibrary`, `paths`, `readContent`, `saveContent`.
- Produces: `addGalleryItem`, `removeGalleryItem`, `moveGalleryItem`, `setGalleryCategory`; `saveImage({ root, filename, buffer, probe, encode })` → entrada de biblioteca; `POST /api/upload?kind=image` → `{ entry }`.

- [ ] **Step 1: Escribe las pruebas de operaciones y medios**

`tests/studio-ops.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addGalleryItem,
  removeGalleryItem,
  moveGalleryItem,
  setGalleryCategory,
} from '../studio/ops.js';

const content = () => ({
  works: { categories: [{ id: 'todo' }, { id: 'retrato' }], items: [{ slug: 'a', cat: 'retrato' }, { slug: 'b', cat: 'retrato' }] },
  i18n: {
    es: { worksAlts: { a: 'A', b: 'B' } },
    en: { worksAlts: { a: 'A', b: 'B' } },
    pt: { worksAlts: { a: 'A', b: 'B' } },
  },
});

test('addGalleryItem añade la foto y el alt en los tres idiomas', () => {
  const data = content();
  addGalleryItem(data, { slug: 'c', cat: 'retrato', altEs: 'C' });
  assert.equal(data.works.items.at(-1).slug, 'c');
  assert.equal(data.i18n.en.worksAlts.c, 'C');
  assert.equal(data.i18n.pt.worksAlts.c, 'C');
});

test('removeGalleryItem quita la foto y sus alts', () => {
  const data = content();
  removeGalleryItem(data, 'a');
  assert.deepEqual(data.works.items.map((item) => item.slug), ['b']);
  assert.equal(data.i18n.es.worksAlts.a, undefined);
});

test('moveGalleryItem y setGalleryCategory actualizan sin duplicar', () => {
  const data = content();
  moveGalleryItem(data, 0, 1);
  assert.deepEqual(data.works.items.map((item) => item.slug), ['b', 'a']);
  setGalleryCategory(data, ['a', 'b'], 'retrato');
  assert.ok(data.works.items.every((item) => item.cat === 'retrato'));
});
```

`tests/studio-media.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { saveImage } from '../scripts/studio/media.mjs';

const run = promisify(execFile);

async function png() {
  const dir = await mkdtemp(join(tmpdir(), 'dgv-png-'));
  const file = join(dir, 'input.png');
  await run('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=64x64:d=1', '-frames:v', '1', file]);
  return readFile(file);
}

test('saveImage crea original, variantes y entrada de biblioteca', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-media-'));
  await mkdir(join(root, 'FOTOS PARA LA GALERIA DE IMAGENES'), { recursive: true });
  await mkdir(join(root, 'assets', 'img', 'works'), { recursive: true });
  await mkdir(join(root, 'content'), { recursive: true });
  await writeFile(join(root, 'content', 'library.json'), '{"images":[]}');

  const buffer = await png();
  const entry = await saveImage({ root, filename: 'Mi Foto (1).PNG', buffer });
  assert.equal(entry.slug, 'mi-foto-1');
  assert.equal(entry.w, 64);

  const source = await readdir(join(root, 'FOTOS PARA LA GALERIA DE IMAGENES'));
  assert.deepEqual(source, ['mi-foto-1.png']);
  const variants = await readdir(join(root, 'assets', 'img', 'works'));
  assert.equal(variants.length, 6);

  const library = JSON.parse(await readFile(join(root, 'content', 'library.json'), 'utf8'));
  assert.equal(library.images[0].slug, 'mi-foto-1');
});

test('saveImage resuelve duplicados y nombres inseguros', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-media-'));
  await mkdir(join(root, 'FOTOS PARA LA GALERIA DE IMAGENES'), { recursive: true });
  await mkdir(join(root, 'assets', 'img', 'works'), { recursive: true });
  await mkdir(join(root, 'content'), { recursive: true });
  await writeFile(join(root, 'content', 'library.json'), '{"images":[]}');

  const buffer = await png();
  await saveImage({ root, filename: '../../Mi Foto.PNG', buffer });
  const second = await saveImage({ root, filename: 'Mi Foto.PNG', buffer });
  assert.equal(second.slug, 'mi-foto-2');
  const source = await readdir(join(root, 'FOTOS PARA LA GALERIA DE IMAGENES'));
  assert.deepEqual(source.sort(), ['mi-foto-2.png', 'mi-foto.png']);
});
```

- [ ] **Step 2: Ejecuta las pruebas para ver que fallan**

Run: `node --test tests/studio-ops.test.js tests/studio-media.test.js`

Expected: FAIL con `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: Implementa `ops.js`**

```js
function ensureAlts(content, slug, altEs) {
  ['es', 'en', 'pt'].forEach((lang) => {
    if (!content.i18n[lang].worksAlts) content.i18n[lang].worksAlts = {};
    content.i18n[lang].worksAlts[slug] = altEs;
  });
}

export function addGalleryItem(content, { slug, cat, altEs }) {
  if (!content.works.items.some((item) => item.slug === slug)) {
    content.works.items.push({ slug, cat });
  }
  ensureAlts(content, slug, altEs);
  return content;
}

export function removeGalleryItem(content, slug) {
  content.works.items = content.works.items.filter((item) => item.slug !== slug);
  ['es', 'en', 'pt'].forEach((lang) => {
    delete content.i18n[lang].worksAlts?.[slug];
  });
  return content;
}

export function moveGalleryItem(content, from, to) {
  const next = [...content.works.items];
  if (from < 0 || to < 0 || from >= next.length || to >= next.length || from === to) return content;
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  content.works.items = next;
  return content;
}

export function setGalleryCategory(content, slugs, cat) {
  const selected = new Set(slugs);
  content.works.items.forEach((item) => {
    if (selected.has(item.slug)) item.cat = cat;
  });
  return content;
}

// Versiones para el navegador: no importan node:path.
export function slugifyClient(value) {
  return String(value)
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function uniqueSlugClient(base, taken) {
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}
```

- [ ] **Step 4: Extrae ffmpeg a `ffmpeg.mjs`**

Mueve `probe` y `encode` desde `optimize-images.mjs` a `scripts/studio/ffmpeg.mjs`:

```js
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

export async function probe(file) {
  const { stdout } = await run('ffprobe', [
    '-v', 'error',
    '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height',
    '-of', 'json',
    file,
  ]);
  const stream = JSON.parse(stdout).streams[0];
  return { width: stream.width, height: stream.height };
}

export async function encodeImage({ input, output, width, format }) {
  const common = ['-y', '-loglevel', 'error', '-i', input, '-vf', `scale='min(${width},iw)':-2`, '-map_metadata', '-1'];
  if (format === 'webp') {
    await run('ffmpeg', [...common, '-c:v', 'libwebp', '-quality', '82', '-compression_level', '5', '-preset', 'photo', output]);
    return;
  }
  await run('ffmpeg', [...common, '-c:v', 'libsvtav1', '-preset', '8', '-crf', '26', '-still-picture', '1', '-pix_fmt', 'yuv420p', '-svtav1-params', 'pred-struct=1', output]);
}
```

Actualiza `scripts/optimize-images.mjs` para importar `probe` y `encodeImage` de `./studio/ffmpeg.mjs`.

- [ ] **Step 5: Implementa `saveImage` en `media.mjs`**

```js
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { slugify } from './paths.mjs';
import { syncLibrary } from './library.mjs';
import { probe, encodeImage } from './ffmpeg.mjs';

const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;
const MAX_IMAGE = 80 * 1024 * 1024;

async function filesIn(dir) {
  try {
    return await readdir(dir);
  } catch {
    return [];
  }
}

export async function saveImage({
  root,
  filename,
  buffer,
  probeImage = probe,
  encode = encodeImage,
}) {
  if (!IMAGE_EXT.test(filename)) throw new Error('Formato de imagen no admitido.');
  if (buffer.length > MAX_IMAGE) throw new Error('La imagen supera 80 MB.');

  const sourceDir = join(root, 'FOTOS PARA LA GALERIA DE IMAGENES');
  const outDir = join(root, 'assets', 'img', 'works');
  const libraryFile = join(root, 'content', 'library.json');
  await mkdir(sourceDir, { recursive: true });
  await mkdir(outDir, { recursive: true });

  const extension = filename.slice(filename.lastIndexOf('.')).toLowerCase();
  const base = slugify(filename) || 'imagen';
  // Se reserva un nombre de archivo único, no un slug: syncLibrary decide el
  // slug final y así una subida nunca puede "robar" el slug de otra imagen.
  const takenFiles = new Set(await filesIn(sourceDir));
  let safeName = `${base}${extension}`;
  let suffix = 2;
  while (takenFiles.has(safeName)) safeName = `${base}-${suffix++}${extension}`;
  const destination = join(sourceDir, safeName);

  await writeFile(destination, buffer);
  try {
    const { images } = await syncLibrary({
      sourceDir,
      outDir,
      libraryFile,
      probe: probeImage,
      encode,
    });

    const entry = images.find((image) => image.file === safeName);
    if (!entry) throw new Error('No se pudo indexar la imagen.');
    return entry;
  } catch (error) {
    // Si el archivo no era una imagen válida, no deja basura en la carpeta.
    await rm(destination, { force: true });
    throw error;
  }
}
```

- [ ] **Step 6: Añade la ruta de subida al servidor**

En `server.mjs`, importa `saveImage` y añade antes del 404:

```js
if (url.pathname === '/api/upload' && req.method === 'POST' && url.searchParams.get('kind') === 'image') {
  const filename = decodeURIComponent(req.headers['x-filename'] ?? '');
  if (!filename) return send(res, 400, { error: 'Falta x-filename.' });
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 80 * 1024 * 1024) return send(res, 413, { error: 'Imagen demasiado grande.' });
    chunks.push(chunk);
  }
  const entry = await saveImage({ root, filename, buffer: Buffer.concat(chunks) });
  return send(res, 200, { entry });
}
```

- [ ] **Step 7: Implementa el panel Trabajo**

`studio/panels/work.js`:

```js
import {
  addGalleryItem,
  removeGalleryItem,
  moveGalleryItem,
  setGalleryCategory,
} from '../ops.js';
import { languageTabs, textField } from '../fields.js';

const LANGS = ['es', 'en', 'pt'];

export default {
  label: 'Trabajo',
  keys: ['works', 'i18n'],
  mount(root, ctx) {
    let filter = 'todo';
    let selected = new Set();

    root.innerHTML = `
      <h2>Trabajo</h2>
      <div class="toolbar">
        <label class="upload">Añadir fotos<input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden></label>
        <select id="bulk-cat">${ctx.store.get().works.categories.map((category) => `<option value="${category.id}">${category.id}</option>`).join('')}</select>
        <button id="apply-cat" type="button">Aplicar categoría</button>
        <span id="selection"></span>
      </div>
      <div class="filters" id="filters"></div>
      <div class="grid" id="grid"></div>
      <p class="hint">Arrastra una foto para reordenar. Alt + flechas también reordena.</p>
    `;

    const grid = root.querySelector('#grid');
    const filters = root.querySelector('#filters');

    function workItems() {
      return ctx.store.get().works.items;
    }

    function renderFilters() {
      filters.innerHTML = ctx.store.get().works.categories.map((category) =>
        `<button type="button" data-filter="${category.id}" class="${filter === category.id ? 'is-active' : ''}">${category.id}</button>`
      ).join('');
      filters.querySelectorAll('button').forEach((button) => {
        button.addEventListener('click', () => { filter = button.dataset.filter; render(); });
      });
    }

    function render() {
      const items = workItems().filter((item) => filter === 'todo' || item.cat === filter);
      grid.innerHTML = items.map((item, index) => `
        <article class="card" draggable="true" data-slug="${item.slug}" data-index="${index}">
          <img src="/img/works/${item.slug}-480.webp" alt="" loading="lazy" />
          <div class="card__meta">
            <strong>${item.slug}</strong>
            <span>${item.cat}</span>
          </div>
          <div class="card__actions">
            <button type="button" data-alt="${item.slug}">Alt</button>
            <button type="button" data-remove="${item.slug}">Quitar</button>
          </div>
        </article>
      `).join('');
      bindCards();
      renderFilters();
    }

    function bindCards() {
      grid.querySelectorAll('.card').forEach((card) => {
        card.addEventListener('dragstart', (event) => {
          event.dataTransfer.setData('text/plain', card.dataset.slug);
        });
        card.addEventListener('dragover', (event) => event.preventDefault());
        card.addEventListener('drop', (event) => {
          event.preventDefault();
          const from = workItems().findIndex((item) => item.slug === event.dataTransfer.getData('text/plain'));
          const to = workItems().findIndex((item) => item.slug === card.dataset.slug);
          if (from < 0 || to < 0 || from === to) return;
          ctx.store.update('works', (works) => {
            const [moved] = works.items.splice(from, 1);
            works.items.splice(to, 0, moved);
          });
          render();
        });
        card.addEventListener('keydown', (event) => {
          if (!event.altKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
          event.preventDefault();
          const from = workItems().findIndex((item) => item.slug === card.dataset.slug);
          const to = event.key === 'ArrowLeft' ? from - 1 : from + 1;
          ctx.store.update('works', (works) => {
            if (to < 0 || to >= works.items.length) return;
            const [moved] = works.items.splice(from, 1);
            works.items.splice(to, 0, moved);
          });
          render();
        });
        card.querySelector('[data-remove]').addEventListener('click', () => {
          ctx.store.updateMany(['works', 'i18n'], (state) => {
            removeGalleryItem(state, card.dataset.slug);
          });
          render();
        });
        card.querySelector('[data-alt]').addEventListener('click', () => openAlt(card.dataset.slug));
        card.addEventListener('click', (event) => {
          if (event.target.closest('button')) return;
          selected.has(card.dataset.slug) ? selected.delete(card.dataset.slug) : selected.add(card.dataset.slug);
          root.querySelector('#selection').textContent = `${selected.size} seleccionadas`;
          card.classList.toggle('is-selected');
        });
      });
    }

    function openAlt(slug) {
      let lang = 'es';
      const dialog = document.createElement('dialog');
      dialog.innerHTML = `<form method="dialog"><h3>Alt de ${slug}</h3><div id="tabs"></div><div id="field"></div><menu><button value="cancel">Cerrar</button></menu></form>`;
      root.append(dialog);
      const tabs = dialog.querySelector('#tabs');
      const field = dialog.querySelector('#field');
      const draw = () => {
        tabs.innerHTML = '';
        tabs.append(languageTabs(lang, (next) => { lang = next; draw(); }));
        field.innerHTML = '';
        field.append(textField({
          label: `Texto alternativo (${lang.toUpperCase()})`,
          value: ctx.store.get().i18n[lang].worksAlts?.[slug] ?? '',
          multiline: true,
          onChange: (value) => {
            ctx.store.update('i18n', (i18n) => { i18n[lang].worksAlts[slug] = value; });
          },
        }));
      };
      draw();
      dialog.addEventListener('close', () => dialog.remove());
      dialog.showModal();
    }

    root.querySelector('input[type=file]').addEventListener('change', async (event) => {
      const files = [...event.target.files];
      const cat = filter === 'todo' ? 'retrato' : filter;
      for (const file of files) {
        const { entry } = await ctx.api.uploadImage(file);
        ctx.registerImage(entry);
        // Una sola transacción: la foto toca works y los alts tocan i18n.
        ctx.store.updateMany(['works', 'i18n'], (state) => {
          addGalleryItem(state, {
            slug: entry.slug,
            cat,
            altEs: file.name.replace(/\.[^.]+$/, ''),
          });
        });
      }
      render();
      ctx.toast(`${files.length} foto(s) añadida(s).`);
      event.target.value = '';
    });

    root.querySelector('#apply-cat').addEventListener('click', () => {
      ctx.store.update('works', (works) => {
        const selection = new Set(selected);
        works.items.forEach((item) => { if (selection.has(item.slug)) item.cat = root.querySelector('#bulk-cat').value; });
      });
      render();
    });

    render();
  },
};
```

Nota: `addGalleryItem` recibe el estado completo dentro de `updateMany`, de modo que `works` e `i18n` quedan marcados como sucios y se guardan juntos en la misma transacción. No se muta el estado por fuera del store.

Además de la cuadrícula, el panel incluye dos bloques de texto:

- **Textos de la sección**: `work.eyebrow`, `work.titleHtml` (titleField), `work.lead`, `work.note`, con pestañas ES/EN/PT.
- **Categorías**: la etiqueta visible de cada categoría (`work.categories.<id>`) en los tres idiomas. No se añaden ni eliminan categorías: el diseño asume las ocho actuales.

Quedan fijos `work.filterLabel`, `work.openImage`, `work.count` y `work.countPartial` (aria y plantillas plurales).

- [ ] **Step 8: Añade los campos reutilizables**

`studio/fields.js`:

```js
export function languageTabs(active, onChange) {
  const wrapper = document.createElement('div');
  wrapper.className = 'tabs';
  ['es', 'en', 'pt'].forEach((lang) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = lang.toUpperCase();
    button.className = lang === active ? 'is-active' : '';
    button.addEventListener('click', () => onChange(lang));
    wrapper.append(button);
  });
  return wrapper;
}

export function textField({
  label,
  value,
  onChange,
  multiline = false,
  hint = '',
  status = '',
  onCopy = null,
}) {
  const wrapper = document.createElement('label');
  wrapper.className = 'field';
  const text = document.createElement('span');
  text.textContent = label;
  const input = document.createElement(multiline ? 'textarea' : 'input');
  input.value = value ?? '';
  if (multiline) input.rows = 4;
  let timer;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => onChange(input.value), 250);
  });
  input.addEventListener('change', () => {
    clearTimeout(timer);
    onChange(input.value);
  });
  wrapper.append(text, input);
  if (hint) {
    const note = document.createElement('small');
    note.textContent = hint;
    wrapper.append(note);
  }
  if (status) {
    const badge = document.createElement('small');
    badge.className = `badge badge--${status === 'traducido' ? 'ok' : 'pending'}`;
    badge.textContent = status;
    wrapper.append(badge);
  }
  if (onCopy) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Copiar de ES';
    button.addEventListener('click', () => {
      input.value = onCopy();
      onChange(input.value);
    });
    wrapper.append(button);
  }
  wrapper.input = input;
  return wrapper;
}

export function chipsField({ label, values, onChange }) {
  const wrapper = document.createElement('div');
  wrapper.className = 'field';
  const title = document.createElement('span');
  title.textContent = label;
  const list = document.createElement('div');
  list.className = 'chips';
  let current = [...values];

  const render = () => {
    list.innerHTML = '';
    current.forEach((value, index) => {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = value;
      const move = (delta) => {
        const to = index + delta;
        if (to < 0 || to >= current.length) return;
        const next = [...current];
        const [item] = next.splice(index, 1);
        next.splice(to, 0, item);
        current = next;
        onChange([...current]);
        render();
      };
      const up = document.createElement('button');
      up.type = 'button';
      up.textContent = '↑';
      up.addEventListener('click', () => move(-1));
      const down = document.createElement('button');
      down.type = 'button';
      down.textContent = '↓';
      down.addEventListener('click', () => move(1));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '×';
      remove.addEventListener('click', () => {
        current = current.filter((_, position) => position !== index);
        onChange([...current]);
        render();
      });
      chip.append(up, down, remove);
      list.append(chip);
    });
    const add = document.createElement('button');
    add.type = 'button';
    add.textContent = '+ Añadir';
    add.addEventListener('click', () => {
      const value = prompt(`${label}: nuevo valor`);
      if (!value) return;
      current = [...current, value];
      onChange([...current]);
      render();
    });
    list.append(add);
  };

  render();
  wrapper.append(title, list);
  return wrapper;
}
```

- [ ] **Step 9: Ejecuta las pruebas**

Run: `node --test tests/studio-ops.test.js tests/studio-media.test.js`

Expected: PASS. Si ffmpeg tarda, el límite por defecto de `node --test` es suficiente.

- [ ] **Step 10: Checkpoint manual**

Run: `npm run studio`, abre Trabajo.

Expected: se ven 89 fotos; al añadir una imagen aparece al final con su miniatura; arrastrar reordena; "Quitar" la saca de la galería; "Guardar" escribe `works.json` e `i18n/*.json` con copia previa; la vista previa muestra el nuevo orden. Recarga el estudio y el orden persiste.

- [ ] **Step 11: Checkpoint**

Run: `npm test` y `npm run build`.

Expected: todo pasa; el build sigue funcionando con las nuevas fotos.

---

### Task 8: Biblioteca, usos y papelera

**Files:**
- Modify: `scripts/studio/media.mjs`
- Modify: `scripts/studio/server.mjs`
- Create: `studio/panels/library.js`
- Modify: `studio/panels/index.js`
- Test: `tests/studio-trash.test.js`

**Interfaces:**
- Consumes: `readContent`, `library.json`, `saveImage`.
- Produces: `findUsages(content, slug)` → `[{ type, id }]`; `deleteLibraryImage({ root, content, slug })` → `{ trashId }`; `listTrash(root)`, `restoreTrash({ root, id })`, `emptyTrash(root)`; rutas `/api/library/delete`, `/api/trash`, `/api/trash/restore`, `/api/trash/empty`.

- [ ] **Step 1: Escribe la prueba de usos y papelera**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findUsages, deleteLibraryImage, listTrash, restoreTrash, emptyTrash } from '../scripts/studio/media.mjs';

const content = () => ({
  works: { items: [{ slug: 'usada', cat: 'retrato' }] },
  services: [{ id: 's1', media: [{ type: 'image', slug: 'usada' }] }],
  bestWorks: [{ id: 'c1', slug: 'usada' }],
});

test('findUsages detecta galería, servicios y casos', () => {
  const usages = findUsages(content(), 'usada');
  assert.deepEqual(usages.map((usage) => usage.type).sort(), ['best', 'gallery', 'service']);
  assert.deepEqual(findUsages(content(), 'libre'), []);
});

test('deleteLibraryImage bloquea si está en uso', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-trash-'));
  await assert.rejects(
    () => deleteLibraryImage({ root, content: content(), slug: 'usada' }),
    /en uso/
  );
});

test('deleteLibraryImage mueve original y variantes, y permite restaurar', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-trash-'));
  const source = join(root, 'FOTOS PARA LA GALERIA DE IMAGENES');
  const variants = join(root, 'assets', 'img', 'works');
  await mkdir(source, { recursive: true });
  await mkdir(variants, { recursive: true });
  await writeFile(join(source, 'libre.jpg'), 'original');
  await writeFile(join(variants, 'libre-1000.webp'), 'variant');
  await mkdir(join(root, 'content'), { recursive: true });
  await writeFile(join(root, 'content', 'library.json'), JSON.stringify({
    images: [{ slug: 'libre', file: 'libre.jpg', w: 10, h: 10, widths: [1000], formats: ['webp'], size: 8, mtimeMs: 1 }],
  }));

  const result = await deleteLibraryImage({ root, content: { works: { items: [] }, services: [], bestWorks: [] }, slug: 'libre' });
  assert.ok(result.trashId);
  assert.deepEqual(await readdir(source), []);
  assert.deepEqual(await readdir(variants), []);
  const afterDelete = JSON.parse(await readFile(join(root, 'content', 'library.json'), 'utf8'));
  assert.deepEqual(afterDelete.images, []);

  const trash = await listTrash(root);
  assert.equal(trash.length, 1);
  assert.equal(trash[0].entry.slug, 'libre');
  assert.equal(trash[0].index, 0);

  await restoreTrash({ root, id: result.trashId });
  assert.deepEqual(await readdir(source), ['libre.jpg']);
  assert.deepEqual(await readdir(variants), ['libre-1000.webp']);
  const afterRestore = JSON.parse(await readFile(join(root, 'content', 'library.json'), 'utf8'));
  assert.equal(afterRestore.images[0].slug, 'libre');

  await deleteLibraryImage({ root, content: { works: { items: [] }, services: [], bestWorks: [] }, slug: 'libre' });
  await emptyTrash(root);
  assert.deepEqual(await listTrash(root), []);
});
```

- [ ] **Step 2: Ejecuta la prueba para ver que falla**

Run: `node --test tests/studio-trash.test.js`

Expected: FAIL con `ERR_MODULE_NOT_FOUND` o `findUsages is not a function`.

- [ ] **Step 3: Implementa usos y papelera en `media.mjs`**

```js
// Añade a los imports existentes de media.mjs:
import { readFile, rename, stat } from 'node:fs/promises';
import { dirname, relative } from 'node:path';
import { timestamp } from './paths.mjs';

const TRASH = 'content/.trash';

export function findUsages(content, slug) {
  const usages = [];
  if (content.works?.items?.some((item) => item.slug === slug)) usages.push({ type: 'gallery', id: slug });
  (content.services ?? []).forEach((service) => {
    if (service.media?.some((media) => media.type === 'image' && media.slug === slug)) usages.push({ type: 'service', id: service.id });
  });
  (content.bestWorks ?? []).forEach((item) => {
    if (item.slug === slug) usages.push({ type: 'best', id: item.id });
  });
  return usages;
}

async function move(from, to) {
  await mkdir(dirname(to), { recursive: true });
  await rename(from, to);
}

export async function deleteLibraryImage({ root, content, slug, now = new Date() }) {
  const usages = findUsages(content, slug);
  if (usages.length) {
    const error = new Error(`La imagen ${slug} está en uso: ${usages.map((u) => `${u.type}:${u.id}`).join(', ')}.`);
    error.usages = usages;
    throw error;
  }

  const libraryFile = join(root, 'content', 'library.json');
  const library = JSON.parse(await readFile(libraryFile, 'utf8'));
  const index = library.images.findIndex((image) => image.slug === slug);
  if (index === -1) throw new Error(`La imagen ${slug} no está en la biblioteca.`);
  const entry = library.images[index];

  let id = timestamp(now);
  let trashDir = join(root, TRASH, id);
  let attempt = 2;
  while (await stat(trashDir).then(() => true, () => false)) {
    id = `${timestamp(now)}-${attempt++}`;
    trashDir = join(root, TRASH, id);
  }
  const items = [];

  const originals = await readdir(join(root, 'FOTOS PARA LA GALERIA DE IMAGENES'));
  if (originals.includes(entry.file)) {
    const from = join(root, 'FOTOS PARA LA GALERIA DE IMAGENES', entry.file);
    const to = join(trashDir, 'FOTOS PARA LA GALERIA DE IMAGENES', entry.file);
    await move(from, to);
    items.push({ from: relative(root, from), to: relative(root, to) });
  }

  for (const width of entry.widths ?? []) {
    for (const format of entry.formats ?? []) {
      const name = `${slug}-${width}.${format}`;
      const from = join(root, 'assets', 'img', 'works', name);
      try {
        await stat(from);
        const to = join(trashDir, 'assets', 'img', 'works', name);
        await move(from, to);
        items.push({ from: relative(root, from), to: relative(root, to) });
      } catch {}
    }
  }

  // La biblioteca se edita directamente: no hace falta ffmpeg ni reescanear.
  library.images.splice(index, 1);
  const tempLibrary = `${libraryFile}.tmp-${process.pid}`;
  await writeFile(tempLibrary, JSON.stringify(library, null, 2));
  await rename(tempLibrary, libraryFile);
  await mkdir(trashDir, { recursive: true });
  await writeFile(
    join(trashDir, 'manifest.json'),
    JSON.stringify({ id, createdAt: now.toISOString(), index, entry, items }, null, 2)
  );

  return { trashId: id, items };
}

export async function listTrash(root) {
  try {
    const dir = join(root, TRASH);
    const entries = await readdir(dir);
    const manifests = [];
    for (const id of entries) {
      try {
        manifests.push(JSON.parse(await readFile(join(dir, id, 'manifest.json'), 'utf8')));
      } catch {}
    }
    return manifests.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function restoreTrash({ root, id }) {
  const dir = join(root, TRASH, id);
  const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
  for (const item of manifest.items) {
    const source = join(root, item.to);
    const destination = join(root, item.from);
    await mkdir(dirname(destination), { recursive: true });
    await rename(source, destination);
  }

  if (manifest.entry) {
    const libraryFile = join(root, 'content', 'library.json');
    const library = JSON.parse(await readFile(libraryFile, 'utf8'));
    if (!library.images.some((image) => image.slug === manifest.entry.slug)) {
      const at = Math.min(manifest.index ?? library.images.length, library.images.length);
      library.images.splice(at, 0, manifest.entry);
      const tempLibrary = `${libraryFile}.tmp-${process.pid}`;
      await writeFile(tempLibrary, JSON.stringify(library, null, 2));
      await rename(tempLibrary, libraryFile);
    }
  }

  await rm(dir, { recursive: true, force: true });
  return { restored: manifest.items.length };
}

export async function emptyTrash(root) {
  const dir = join(root, TRASH);
  const entries = await readdir(dir).catch(() => []);
  for (const entry of entries) await rm(join(dir, entry), { recursive: true, force: true });
  return { removed: entries.length };
}
```

Los manifiestos de papelera guardan la entrada completa de `library.json` y su índice original, de modo que restaurar no necesita volver a sondear ni codificar con ffmpeg.

- [ ] **Step 4: Añade las rutas al servidor**

```js
if (url.pathname === '/api/library/delete' && req.method === 'POST') {
  const body = await readJsonBody(req);
  const { content } = await readContent(root);
  const result = await deleteLibraryImage({ root, content, slug: body.slug });
  return send(res, 200, result);
}
if (url.pathname === '/api/trash' && req.method === 'GET') {
  return send(res, 200, { items: await listTrash(root) });
}
if (url.pathname === '/api/trash/restore' && req.method === 'POST') {
  const body = await readJsonBody(req);
  return send(res, 200, await restoreTrash({ root, id: body.id }));
}
if (url.pathname === '/api/trash/empty' && req.method === 'POST') {
  return send(res, 200, await emptyTrash(root));
}
```

- [ ] **Step 5: Implementa el panel Biblioteca**

`studio/panels/library.js`: cuadrícula con miniatura, slug, dimensiones, usos y botón Eliminar. El botón llama a `api.deleteLibrary(slug)` y recarga el contenido; si hay usos, muestra el detalle en un aviso. Incluye un botón “Añadir imágenes” que reutiliza `api.uploadImage` sin añadirlas a la galería. Estructura:

```js
import { addGalleryItem } from '../ops.js';

export default {
  label: 'Biblioteca',
  keys: [],
  async mount(root, ctx) {
    root.innerHTML = `
      <h2>Biblioteca</h2>
      <p class="hint">Añade imágenes aquí para reutilizarlas en la galería, servicios o casos.</p>
      <label class="upload">Añadir imágenes<input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden></label>
      <label class="filter"><input type="checkbox" id="only-unused" /> Solo sin usar</label>
      <div class="grid" id="library"></div>
    `;
    const grid = root.querySelector('#library');
    root.querySelector('#only-unused').addEventListener('change', renderLibrary);

    root.querySelector('input[type=file]').addEventListener('change', async (event) => {
      for (const file of event.target.files) {
        const { entry } = await ctx.api.uploadImage(file);
        ctx.registerImage(entry);
      }
      event.target.value = '';
      await renderLibrary();
      ctx.toast('Imágenes añadidas a la biblioteca.');
    });

    async function renderLibrary() {
      const { library } = await ctx.api.load();
      const state = ctx.store.get();
      const unsaved = ctx.store.dirty();
      const onlyUnused = root.querySelector('#only-unused').checked;
      const categoryIds = state.works.categories.map((category) => category.id);
      const usagesOf = (image) => [
        state.works.items.some((item) => item.slug === image.slug) ? 'galería' : null,
        state.services.some((service) => service.media?.some((media) => media.slug === image.slug)) ? 'servicios' : null,
        state.bestWorks.some((item) => item.slug === image.slug) ? 'casos' : null,
      ].filter(Boolean);
      const images = onlyUnused
        ? library.images.filter((image) => usagesOf(image).length === 0)
        : library.images;
      grid.innerHTML = `${unsaved ? '<p class="warn">Guarda o descarta los cambios antes de borrar: el servidor debe comprobar todos los usos.</p>' : ''}${images.map((image) => {
        const inGallery = state.works.items.some((item) => item.slug === image.slug);
        const usages = usagesOf(image);
        return `<article class="card">
          <img src="/img/works/${image.slug}-480.webp" alt="" loading="lazy" />
          <strong>${image.slug}</strong>
          <span>${image.w}×${image.h} · ${Math.round((image.size ?? 0) / 1024)} KB · ${(image.widths?.length ?? 0) * (image.formats?.length ?? 0)} variantes · ${usages.join(', ') || 'sin usar'}</span>
          ${inGallery ? '' : `<button type="button" data-add="${image.slug}">Añadir a galería</button>`}
          <button type="button" data-delete="${image.slug}" ${unsaved ? 'disabled' : ''}>Eliminar</button>
        </article>`;
      }).join('')}`;

      grid.querySelectorAll('[data-add]').forEach((button) => {
        button.addEventListener('click', () => {
          const slug = button.dataset.add;
          const cat = prompt(`Categoría para ${slug}:`, 'retrato');
          if (!cat || !categoryIds.includes(cat)) return ctx.toast('Categoría no válida.');
          const alt = prompt('Texto alternativo en español:', slug) ?? '';
          ctx.store.updateMany(['works', 'i18n'], (next) => {
            addGalleryItem(next, { slug, cat, altEs: alt });
          });
          ctx.toast('Añadida a la galería. Guarda para publicarla.');
          renderLibrary();
        });
      });

      grid.querySelectorAll('[data-delete]').forEach((button) => {
        button.addEventListener('click', async () => {
          if (!confirm(`¿Mover ${button.dataset.delete} a la papelera?`)) return;
          try {
            await ctx.api.deleteLibrary(button.dataset.delete);
            ctx.unregisterImage(button.dataset.delete);
            ctx.toast('Imagen movida a la papelera.');
            ctx.refreshPreview();
            await renderLibrary();
          } catch (error) {
            ctx.toast(error.message);
          }
        });
      });
    }

    await renderLibrary();
  },
};
```

Añade `deleteLibrary(slug)` y `load()` al cliente API.

- [ ] **Step 6: Ejecuta las pruebas y el checkpoint**

Run: `node --test tests/studio-trash.test.js`

Expected: PASS.

Run: `npm run studio`, abre Biblioteca.

Expected: 92 imágenes; las usadas muestran su uso; eliminar una usada se bloquea con el detalle; eliminar una libre la mueve a la papelera y desaparece de la biblioteca; la vista previa no se rompe.

- [ ] **Step 7: Checkpoint**

Run: `npm test` y `npm run build`.

Expected: todo pasa. Anota en el ledger que la papelera contiene el archivo y que se puede restaurar (la UI de restauración llega en la Tarea 14).

---

### Task 9: Panel Reels y subida de video

**Files:**
- Modify: `scripts/studio/media.mjs`
- Modify: `scripts/studio/server.mjs`
- Modify: `studio/ops.js`
- Create: `studio/panels/reels.js`
- Modify: `studio/panels/index.js`
- Test: `tests/studio-reel.test.js`

**Interfaces:**
- Consumes: `paths`, `ffmpeg`, `readContent`.
- Produces: `buildReelArgs({input,output})`, `buildPosterArgs({input,output})`, `saveReel({root,filename,tempPath})` → `{src,poster,version}`; `addReel`, `removeReel`, `moveReel`; `POST /api/upload?kind=video`.

- [ ] **Step 1: Escribe las pruebas**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { buildReelArgs, buildPosterArgs, saveReel } from '../scripts/studio/media.mjs';
import { addReel, removeReel, moveReel, replaceReel } from '../studio/ops.js';

const run = promisify(execFile);

test('los argumentos de ffmpeg normalizan a 9:16 sin audio', () => {
  const args = buildReelArgs({ input: 'in.mov', output: 'out.mp4' });
  assert.ok(args.includes('-an'));
  assert.ok(args.includes('+faststart'));
  assert.ok(args.join(' ').includes("min(960,ih)"));
  assert.ok(buildPosterArgs({ input: 'in.mp4', output: 'out.webp' }).includes('libwebp'));
});

test('saveReel transcodifica, genera póster y devuelve versión', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-reel-'));
  await mkdir(join(root, 'assets', 'video'), { recursive: true });
  const input = join(root, 'input.mp4');
  await run('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'testsrc=size=360x640:rate=30:duration=1',
    '-pix_fmt', 'yuv420p', input,
  ]);

  const reel = await saveReel({ root, filename: 'Mi Reel.MOV', tempPath: input });
  assert.match(reel.src, /^\/video\/reel-mi-reel-\d+\.mp4$/);
  assert.match(reel.poster, /^\/video\/reel-mi-reel-\d+\.webp$/);
  assert.ok(Number.isInteger(reel.version));
  assert.ok((await stat(join(root, 'assets', reel.src))).size > 1000);
  assert.ok((await stat(join(root, 'assets', reel.poster))).size > 100);
});

test('addReel, moveReel y removeReel mantienen reels y textos', () => {
  const content = {
    reels: [{ id: 'a' }, { id: 'b' }],
    i18n: { es: { reels: { items: { a: {} } } }, en: { reels: { items: { a: {} } } }, pt: { reels: { items: { a: {} } } } },
  };
  addReel(content, { id: 'c', src: '/video/c.mp4', poster: '/video/c.webp', version: 1, title: 'C', category: 'Test' });
  assert.equal(content.reels.length, 3);
  assert.equal(content.i18n.en.reels.items.c.title, 'C');
  moveReel(content, 2, 0);
  assert.deepEqual(content.reels.map((reel) => reel.id), ['c', 'a', 'b']);
  removeReel(content, 'a');
  assert.deepEqual(content.reels.map((reel) => reel.id), ['c', 'b']);
  assert.equal(content.i18n.pt.reels.items.a, undefined);
});

test('removeReel bloquea si un servicio lo usa y replaceReel propaga el src', () => {
  const content = {
    reels: [{ id: 'a', src: '/video/a.mp4', poster: '/video/a.webp', version: 1 }],
    services: [{ id: 's', media: [{ type: 'video', src: '/video/a.mp4', poster: '/video/a.webp', version: 1 }] }],
    i18n: { es: { reels: { items: { a: {} } } }, en: { reels: { items: { a: {} } } }, pt: { reels: { items: { a: {} } } } },
  };
  assert.throws(() => removeReel(content, 'a'), /en uso/);
  replaceReel(content, 'a', { src: '/video/b.mp4', poster: '/video/b.webp', version: 3 });
  assert.equal(content.reels[0].src, '/video/b.mp4');
  assert.equal(content.services[0].media[0].src, '/video/b.mp4');
  assert.equal(content.services[0].media[0].version, 3);
});
```

- [ ] **Step 2: Ejecuta las pruebas para ver que fallan**

Run: `node --test tests/studio-reel.test.js`

Expected: FAIL con `buildReelArgs is not a function`.

- [ ] **Step 3: Implementa el video en `media.mjs`**

```js
// Añade a los imports existentes de media.mjs:
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

export function buildReelArgs({ input, output }) {
  return [
    '-y', '-loglevel', 'error',
    '-i', input,
    '-vf', "scale=-2:'min(960,ih)'",
    '-c:v', 'libx264',
    '-preset', 'slow',
    '-crf', '28',
    '-maxrate', '300k',
    '-bufsize', '600k',
    '-profile:v', 'high',
    '-pix_fmt', 'yuv420p',
    '-an',
    '-movflags', '+faststart',
    output,
  ];
}

export function buildPosterArgs({ input, output }) {
  return [
    '-y', '-loglevel', 'error',
    '-ss', '0.5',
    '-i', input,
    '-frames:v', '1',
    '-vf', "scale=-2:'min(960,ih)'",
    '-c:v', 'libwebp',
    '-quality', '80',
    output,
  ];
}

export async function saveReel({ root, filename, tempPath, now = new Date() }) {
  const name = `reel-${slugify(filename) || 'video'}-${now.getTime()}`;
  const output = join(root, 'assets', 'video', `${name}.mp4`);
  const poster = join(root, 'assets', 'video', `${name}.webp`);
  await mkdir(dirname(output), { recursive: true });

  try {
    await run('ffmpeg', buildReelArgs({ input: tempPath, output }));
    await run('ffmpeg', buildPosterArgs({ input: output, output: poster }));
    const info = await stat(output);
    if (info.size < 1000) throw new Error('El video quedó vacío.');
    return {
      src: `/video/${name}.mp4`,
      poster: `/video/${name}.webp`,
      version: now.getTime(),
    };
  } catch (error) {
    await rm(output, { force: true });
    await rm(poster, { force: true });
    throw error;
  }
}
```

- [ ] **Step 4: Añade las operaciones de reels**

En `studio/ops.js`:

```js
export function addReel(content, { id, src, poster, version, title, category }) {
  content.reels.push({ id, src, poster, version });
  ['es', 'en', 'pt'].forEach((lang) => {
    content.i18n[lang].reels.items[id] = { title, category };
  });
  return content;
}

export function removeReel(content, id) {
  const base = (value) => String(value ?? '').replace(/\?v=\d+$/, '');
  const reel = content.reels.find((item) => item.id === id);
  const usages = (content.services ?? []).filter((service) =>
    (service.media ?? []).some(
      (media) => media.type === 'video' && base(media.src) === base(reel?.src)
    )
  );
  if (usages.length) {
    throw new Error(`El reel ${id} está en uso en: ${usages.map((service) => service.id).join(', ')}.`);
  }
  content.reels = content.reels.filter((item) => item.id !== id);
  ['es', 'en', 'pt'].forEach((lang) => {
    delete content.i18n[lang].reels.items[id];
  });
  return content;
}

export function replaceReel(content, id, { src, poster, version }) {
  const reel = content.reels.find((item) => item.id === id);
  if (!reel) throw new Error(`El reel ${id} no existe.`);
  const previous = reel.src;
  Object.assign(reel, { src, poster, version });
  // Los servicios que apuntaban al video anterior pasan al nuevo.
  (content.services ?? []).forEach((service) => {
    (service.media ?? []).forEach((media) => {
      if (media.type === 'video' && media.src === previous) {
        media.src = src;
        media.poster = poster;
        media.version = version;
      }
    });
  });
  return content;
}

export function moveReel(content, from, to) {
  const next = [...content.reels];
  if (from < 0 || to < 0 || from >= next.length || to >= next.length || from === to) return content;
  const [reel] = next.splice(from, 1);
  next.splice(to, 0, reel);
  content.reels = next;
  return content;
}
```

- [ ] **Step 5: Añade la ruta de video al servidor**

```js
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { extname, join } from 'node:path';
import { mkdir, rm } from 'node:fs/promises';

const MAX_VIDEO = 1536 * 1024 * 1024;

if (
  url.pathname === '/api/upload' &&
  req.method === 'POST' &&
  url.searchParams.get('kind') === 'video'
) {
  if (Number(req.headers['content-length'] ?? 0) > MAX_VIDEO) {
    return send(res, 413, { error: 'Video demasiado grande.' });
  }
  const filename = decodeURIComponent(req.headers['x-filename'] ?? '');
  if (!filename) return send(res, 400, { error: 'Falta x-filename.' });
  const extension = extname(filename).toLowerCase();
  if (!['.mp4', '.mov', '.webm'].includes(extension)) {
    return send(res, 400, { error: 'Formato de video no admitido.' });
  }
  const tempDir = join(root, 'content', '.tmp');
  await mkdir(tempDir, { recursive: true });
  const temp = join(tempDir, `upload-${Date.now()}${extension}`);
  let received = 0;
  const limit = new Transform({
    transform(chunk, _encoding, callback) {
      received += chunk.length;
      if (received > MAX_VIDEO) {
        callback(Object.assign(new Error('Video demasiado grande.'), { status: 413 }));
        return;
      }
      callback(null, chunk);
    },
  });
  try {
    await pipeline(req, limit, createWriteStream(temp));
    const reel = await saveReel({ root, filename, tempPath: temp });
    return send(res, 200, { reel });
  } finally {
    await rm(temp, { force: true });
  }
}
```

- [ ] **Step 6: Implementa el panel Reels**

`studio/panels/reels.js`: tarjetas con póster, `video` de vista previa (mudo), título y categoría por idioma, botones Subir/Reemplazar/Eliminar y flechas de orden. Mientras sube, muestra “Subiendo y comprimiendo…”, deshabilita el botón y no permitas cerrar el estudio. Reutiliza `languageTabs` y `textField`. Al subir:

```js
import { slugifyClient, uniqueSlugClient } from '../ops.js';

const { reel } = await ctx.api.uploadVideo(file);
const id = uniqueSlugClient(slugifyClient(titleEs) || 'reel', new Set(content.reels.map((item) => item.id)));
ctx.store.update('reels', (reels) => { reels.push({ id, ...reel }); });
ctx.store.update('i18n', (i18n) => {
  ['es', 'en', 'pt'].forEach((lang) => {
    i18n[lang].reels.items[id] = { title: titleEs, category: 'General' };
  });
});
```

Reemplazar: sube el archivo nuevo y actualiza `src/poster/version` conservando el id y los textos; actualiza también cualquier medio de servicio que apuntara al `src` anterior. Eliminar: confirma, comprueba que ningún servicio use el reel y quita la entrada de `reels` y de los tres `i18n`. Los archivos viejos no se borran en el momento: quedan como huérfanos hasta que se ejecute **Ajustes → Limpiar medios huérfanos**, que los mueve a la papelera. Así un cambio sin guardar nunca deja el sitio apuntando a un archivo movido.

Añade al cliente API:

```js
uploadVideo(file) {
  return request('/api/upload?kind=video', {
    method: 'POST',
    headers: { 'x-filename': encodeURIComponent(file.name) },
    body: file,
  });
},
```

- [ ] **Step 7: Ejecuta las pruebas y el checkpoint**

Run: `node --test tests/studio-reel.test.js`

Expected: PASS.

Run: `npm run studio`, abre Reels.

Expected: 5 tarjetas; subir un video corto muestra el póster, el video se reproduce en silencio, el orden cambia con las flechas y el título cambia en ES/EN/PT; guardar y recargar conserva todo. La vista previa usa `?v=` nuevo y no muestra el video anterior.

- [ ] **Step 8: Checkpoint**

Run: `npm test` y `npm run build`.

Expected: todo pasa.

---

### Task 10: Panel Servicios y medios ordenables

**Files:**
- Modify: `content/services.json` (quitar `number` y `tagCount`)
- Modify: `js/data/services.js` (derivar número y tagCount)
- Modify: `scripts/studio/validate.mjs` (tags, media y rotación)
- Modify: `scripts/studio/server.mjs` (sin rutas nuevas)
- Modify: `studio/ops.js`
- Create: `studio/panels/services.js`
- Modify: `studio/panels/index.js`
- Test: `tests/studio-services.test.js`

**Interfaces:**
- Consumes: `readContent`, biblioteca, reels.
- Produces: `addService`, `removeService`, `addServiceMedia`, `removeServiceMedia`, `moveServiceMedia`, `setServiceRotation`; `services` con `number` derivado y `tagCount` desde ES.

- [ ] **Step 1: Escribe las pruebas**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addService,
  removeService,
  addServiceMedia,
  removeServiceMedia,
  moveServiceMedia,
  setServiceRotation,
} from '../studio/ops.js';
import { validateContent } from '../scripts/studio/validate.mjs';

const content = () => ({
  manifest: { schemaVersion: 1 },
  site: {},
  works: { categories: [{ id: 'todo' }], items: [] },
  reels: [],
  services: [{ id: 's1', media: [{ type: 'image', slug: 'a' }] }],
  bestWorks: [],
  skills: { tools: [], softSkills: [] },
  i18n: {
    es: { services: { items: { s1: { tags: ['A', 'B'], media: ['A'] } } }, worksAlts: {} },
    en: { services: { items: { s1: { tags: ['A', 'B'], media: ['A'] } } }, worksAlts: {} },
    pt: { services: { items: { s1: { tags: ['A', 'B'], media: ['A'] } } }, worksAlts: {} },
  },
});

test('addService crea textos y media vacíos coherentes', () => {
  const data = content();
  addService(data, { id: 's2', title: 'Nuevo', short: 'Nuevo', description: 'Texto', tags: ['A'] });
  assert.equal(data.services.length, 2);
  assert.deepEqual(data.i18n.es.services.items.s2.tags, ['A']);
  assert.deepEqual(data.i18n.pt.services.items.s2.media, []);
});

test('las operaciones de media mantienen el alt alineado', () => {
  const data = content();
  addServiceMedia(data, 's1', { type: 'image', slug: 'b' });
  assert.equal(data.services[0].media.length, 2);
  assert.equal(data.i18n.en.services.items.s1.media.length, 2);
  moveServiceMedia(data, 's1', 1, 0);
  assert.equal(data.services[0].media[0].slug, 'b');
  removeServiceMedia(data, 's1', 0);
  assert.equal(data.services[0].media[0].slug, 'a');
  assert.equal(data.i18n.es.services.items.s1.media.length, 1);
});

test('setServiceRotation valida las formas', () => {
  const data = content();
  setServiceRotation(data, 's1', { range: [2000, 3000] });
  assert.deepEqual(data.services[0].rotate, { range: [2000, 3000] });
});

test('validateContent detecta tags desparejados y rotación inválida', () => {
  const data = content();
  data.i18n.en.services.items.s1.tags = ['A'];
  data.services[0].rotate = { range: [5000, 1000] };
  const { errors } = validateContent({ content: data, library: { images: [{ slug: 'a' }] }, fileExists: () => true });
  assert.ok(errors.some((error) => /tags/i.test(error.message)));
  assert.ok(errors.some((error) => /rotación/i.test(error.message)));
});
```

- [ ] **Step 2: Ejecuta las pruebas para ver que fallan**

Run: `node --test tests/studio-services.test.js`

Expected: FAIL con `addService is not a function`.

- [ ] **Step 3: Implementa las operaciones**

```js
export function addService(content, { id, title, short, description, tags }) {
  content.services.push({ id, media: [], rotate: null });
  ['es', 'en', 'pt'].forEach((lang) => {
    content.i18n[lang].services.items[id] = {
      title,
      short,
      description,
      tags: [...tags],
      media: [],
    };
  });
  return content;
}

export function removeService(content, id) {
  content.services = content.services.filter((service) => service.id !== id);
  ['es', 'en', 'pt'].forEach((lang) => {
    delete content.i18n[lang].services.items[id];
  });
  return content;
}

export function addServiceMedia(content, serviceId, media) {
  const service = content.services.find((item) => item.id === serviceId);
  if (!service) return content;
  service.media.push(media);
  ['es', 'en', 'pt'].forEach((lang) => {
    const label = media.type === 'image' ? media.slug : 'Video';
    content.i18n[lang].services.items[serviceId].media.push(label);
  });
  return content;
}

export function removeServiceMedia(content, serviceId, index) {
  const service = content.services.find((item) => item.id === serviceId);
  if (!service) return content;
  service.media.splice(index, 1);
  ['es', 'en', 'pt'].forEach((lang) => {
    content.i18n[lang].services.items[serviceId].media.splice(index, 1);
  });
  return content;
}

export function moveServiceMedia(content, serviceId, from, to) {
  const service = content.services.find((item) => item.id === serviceId);
  if (!service) return content;
  const next = [...service.media];
  if (from < 0 || to < 0 || from >= next.length || to >= next.length || from === to) return content;
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  service.media = next;
  ['es', 'en', 'pt'].forEach((lang) => {
    const labels = content.i18n[lang].services.items[serviceId].media;
    const [label] = labels.splice(from, 1);
    labels.splice(to, 0, label);
  });
  return content;
}

export function setServiceRotation(content, serviceId, rotate) {
  const service = content.services.find((item) => item.id === serviceId);
  if (service) service.rotate = rotate;
  return content;
}
```

- [ ] **Step 4: Deriva número y tagCount en el envoltorio**

`js/data/services.js`:

```js
import servicesData from '../../content/services.json' with { type: 'json' };
import es from '../../content/i18n/es.json' with { type: 'json' };

const image = (slug, width = 1000) => ({
  type: 'image',
  src: `/img/works/${slug}-${width}.avif`,
  fallback: `/img/works/${slug}-${width}.webp`,
});

const withVersion = (value, version) =>
  `${value}${value.includes('?') ? '&' : '?'}v=${version}`;

export const services = servicesData.map((service, index) => ({
  ...service,
  number: String(index + 1).padStart(2, '0'),
  tagCount: es.services.items[service.id]?.tags?.length ?? 0,
  media: service.media.map((item) => {
    if (item.type === 'image') return { ...item, ...image(item.slug) };
    const version = item.version ?? 1;
    return {
      ...item,
      src: withVersion(item.src, version),
      poster: withVersion(item.poster, version),
    };
  }),
}));
```

Elimina `number` y `tagCount` de `content/services.json`.

- [ ] **Step 5: Añade validación de tags, media y rotación**

En `validateContent`, dentro del bucle de servicios:

```js
const esItem = i18n?.es?.services?.items?.[service.id];
['en', 'pt'].forEach((lang) => {
  const item = i18n?.[lang]?.services?.items?.[service.id];
  if (!item || !esItem) return;
  if (item.tags.length !== esItem.tags.length) {
    fail(`i18n.${lang}.services.items.${service.id}.tags`, 'El número de tags no coincide con español.');
  }
  if (item.media.length !== service.media.length) {
    fail(`i18n.${lang}.services.items.${service.id}.media`, 'El número de descripciones no coincide con los medios.');
  }
});
if (service.rotate) {
  const valid =
    (Number.isFinite(service.rotate.interval) && service.rotate.interval > 0) ||
    (Array.isArray(service.rotate.range) &&
      service.rotate.range.length === 2 &&
      service.rotate.range[0] > 0 &&
      service.rotate.range[0] < service.rotate.range[1]);
  if (!valid) fail(`services[${index}].rotate`, 'Rotación inválida.');
}
```

- [ ] **Step 6: Implementa el panel Servicios**

`studio/panels/services.js`: lista de servicios con:

- Título, short, descripción y tags por idioma (pestañas).
- Lista de medios con miniatura/póster, botones subir/bajar/quitar.
- “Añadir medio” con un selector que mezcla biblioteca y reels.
- Rotación: `sin rotación`, `intervalo` (número ms) o `rango` (mín/máx).
- Botones “Añadir servicio” y “Eliminar servicio” con confirmación.

El selector de medios:

```js
const images = ctx.library.images.map((image) => ({
  value: `image:${image.slug}`,
  label: `Imagen · ${image.slug}`,
}));
const reels = ctx.store.get().reels.map((reel) => ({
  value: `video:${reel.id}`,
  label: `Reel · ${reel.id}`,
}));
```

Al elegir un reel, guarda `{ type: 'video', src, poster, version }`; al elegir una imagen, `{ type: 'image', slug }`. Tras cambiar medios, actualiza la lista de descripciones por idioma con `textField` y guarda.

- [ ] **Step 7: Ejecuta las pruebas y el checkpoint**

Run: `node --test tests/studio-services.test.js`

Expected: PASS.

Run: `npm run studio`, abre Servicios.

Expected: cambiar un título se refleja en la vista previa al guardar; añadir una imagen la pone al final y crea su descripción pendiente; reordenar medios cambia la vista previa; la rotación inválida bloquea el guardado con un error claro.

- [ ] **Step 8: Checkpoint**

Run: `npm test` y `npm run build`.

Expected: todo pasa; los servicios siguen mostrando 5 elementos y las mismas imágenes.

---

### Task 11: Mejores trabajos y Skills

**Files:**
- Modify: `studio/ops.js`
- Modify: `scripts/studio/validate.mjs` (AI nameKey, áreas, soft skills)
- Create: `studio/panels/best.js`
- Create: `studio/panels/skills.js`
- Modify: `studio/panels/index.js`
- Test: `tests/studio-best-skills.test.js`

**Interfaces:**
- Consumes: biblioteca, i18n.
- Produces: `addCase`, `removeCase`, `moveCase`; `addTool`, `removeTool`, `addAiTool`, `removeAiTool`, `addSoftSkill`, `removeSoftSkill`, `addArea`, `removeArea`.

- [ ] **Step 1: Escribe las pruebas**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addCase,
  removeCase,
  moveCase,
  addTool,
  removeTool,
  addSoftSkill,
  removeSoftSkill,
  addArea,
  removeArea,
} from '../studio/ops.js';

const content = () => ({
  bestWorks: [{ id: 'a', slug: 'img-a', year: '2024' }],
  skills: { tools: [{ id: 't1', name: 'Tool', rank: 2, areaKey: 'area' }], aiTools: [], softSkills: ['soft'] },
  i18n: {
    es: { best: { items: { a: { title: 'A', category: 'C', client: 'X', description: 'D', tags: ['T'] } } }, skills: { tools: { area: { area: 'Área' } }, soft: { soft: 'Soft' }, ai: {} } },
    en: { best: { items: { a: { title: 'A', category: 'C', client: 'X', description: 'D', tags: ['T'] } } }, skills: { tools: { area: { area: 'Area' } }, soft: { soft: 'Soft' }, ai: {} } },
    pt: { best: { items: { a: { title: 'A', category: 'C', client: 'X', description: 'D', tags: ['T'] } } }, skills: { tools: { area: { area: 'Área' } }, soft: { soft: 'Soft' }, ai: {} } },
  },
});

test('addCase y removeCase mantienen los textos', () => {
  const data = content();
  addCase(data, { id: 'b', slug: 'img-b', year: '2025', title: 'B', category: 'C', client: 'X', description: 'D', tags: ['T'] });
  assert.equal(data.bestWorks.at(-1).id, 'b');
  assert.equal(data.i18n.en.best.items.b.title, 'B');
  removeCase(data, 'a');
  assert.deepEqual(data.bestWorks.map((item) => item.id), ['b']);
  assert.equal(data.i18n.es.best.items.a, undefined);
});

test('moveCase reordena', () => {
  const data = content();
  addCase(data, { id: 'b', slug: 'img-b', year: '2025', title: 'B', category: 'C', client: 'X', description: 'D', tags: ['T'] });
  moveCase(data, 1, 0);
  assert.deepEqual(data.bestWorks.map((item) => item.id), ['b', 'a']);
});

test('addArea y addSoftSkill crean claves en los tres idiomas', () => {
  const data = content();
  addArea(data, { key: 'nueva', labels: { es: 'Nueva', en: 'New', pt: 'Nova' } });
  assert.equal(data.i18n.pt.skills.tools.nueva.area, 'Nova');
  addSoftSkill(data, { key: 'nueva-soft', labels: { es: 'Nueva', en: 'New', pt: 'Nova' } });
  assert.equal(data.i18n.en.skills.soft['nueva-soft'], 'New');
  addTool(data, { id: 't2', name: 'Otra', rank: 1, areaKey: 'nueva' });
  assert.equal(data.skills.tools.at(-1).id, 't2');
  removeTool(data, 't1');
  assert.deepEqual(data.skills.tools.map((tool) => tool.id), ['t2']);
  assert.throws(() => removeArea(data, 'nueva'), /en uso/);
  removeSoftSkill(data, 'nueva-soft');
  assert.equal(data.i18n.es.skills.soft['nueva-soft'], undefined);
});
```

- [ ] **Step 2: Ejecuta la prueba para ver que falla**

Run: `node --test tests/studio-best-skills.test.js`

Expected: FAIL con `addCase is not a function`.

- [ ] **Step 3: Implementa las operaciones**

```js
export function addCase(content, { id, slug, year, title, category, client, description, tags }) {
  content.bestWorks.push({ id, slug, year });
  ['es', 'en', 'pt'].forEach((lang) => {
    content.i18n[lang].best.items[id] = { title, category, client, description, tags: [...tags] };
  });
  return content;
}

export function removeCase(content, id) {
  content.bestWorks = content.bestWorks.filter((item) => item.id !== id);
  ['es', 'en', 'pt'].forEach((lang) => delete content.i18n[lang].best.items[id]);
  return content;
}

export function moveCase(content, from, to) {
  const next = [...content.bestWorks];
  if (from < 0 || to < 0 || from >= next.length || to >= next.length || from === to) return content;
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  content.bestWorks = next;
  return content;
}

export function addTool(content, { id, name, rank, areaKey }) {
  content.skills.tools.push({ id, name, rank, areaKey });
  return content;
}

export function removeTool(content, id) {
  content.skills.tools = content.skills.tools.filter((tool) => tool.id !== id);
  return content;
}

export function addAiTool(content, { id, name, rank, nameKey, labels }) {
  content.skills.aiTools.push({ id, name, rank, ...(nameKey ? { nameKey } : {}) });
  if (nameKey) {
    ['es', 'en', 'pt'].forEach((lang) => {
      content.i18n[lang].skills.ai[nameKey] = labels[lang];
    });
  }
  return content;
}

export function removeAiTool(content, id) {
  const tool = content.skills.aiTools.find((item) => item.id === id);
  content.skills.aiTools = content.skills.aiTools.filter((item) => item.id !== id);
  if (tool?.nameKey) {
    ['es', 'en', 'pt'].forEach((lang) => delete content.i18n[lang].skills.ai[tool.nameKey]);
  }
  return content;
}

export function addSoftSkill(content, { key, labels }) {
  content.skills.softSkills.push(key);
  ['es', 'en', 'pt'].forEach((lang) => {
    content.i18n[lang].skills.soft[key] = labels[lang];
  });
  return content;
}

export function removeSoftSkill(content, key) {
  content.skills.softSkills = content.skills.softSkills.filter((item) => item !== key);
  ['es', 'en', 'pt'].forEach((lang) => delete content.i18n[lang].skills.soft[key]);
  return content;
}

export function addArea(content, { key, labels }) {
  ['es', 'en', 'pt'].forEach((lang) => {
    content.i18n[lang].skills.tools[key] = { area: labels[lang] };
  });
  return content;
}

export function removeArea(content, key) {
  if (content.skills.tools.some((tool) => tool.areaKey === key)) {
    throw new Error(`El área ${key} está en uso.`);
  }
  ['es', 'en', 'pt'].forEach((lang) => delete content.i18n[lang].skills.tools[key]);
  return content;
}
```

- [ ] **Step 4: Amplía la validación**

Añade en `validateContent` el bucle completo de herramientas de IA (no existe en la Tarea 3):

```js
const aiIds = new Set();
(skills?.aiTools ?? []).forEach((tool, index) => {
  const path = `skills.aiTools[${index}]`;
  if (!SLUG.test(tool.id)) fail(`${path}.id`, 'Id inválido.');
  if (aiIds.has(tool.id)) fail(`${path}.id`, `Id duplicado: ${tool.id}.`);
  aiIds.add(tool.id);
  if (![1, 2, 3].includes(tool.rank)) fail(`${path}.rank`, 'Nivel fuera de 1–3.');
  if (tool.nameKey) {
    LANGS.forEach((lang) => {
      if (!i18n?.[lang]?.skills?.ai?.[tool.nameKey]) {
        fail(`i18n.${lang}.skills.ai.${tool.nameKey}`, 'Falta el nombre traducido de la herramienta de IA.');
      }
    });
  }
});
```

Y un aviso para casos con foto no apaisada, más la comprobación de tags por idioma:

```js
const image = (library.images ?? []).find((entry) => entry.slug === item.slug);
if (image && image.w < image.h) {
  warn(`bestWorks[${index}].slug`, 'La foto es vertical; el diseño de casos espera horizontal.');
}
const esTags = i18n?.es?.best?.items?.[item.id]?.tags ?? [];
['en', 'pt'].forEach((lang) => {
  const tags = i18n?.[lang]?.best?.items?.[item.id]?.tags;
  if (!Array.isArray(tags) || tags.length !== esTags.length) {
    fail(`i18n.${lang}.best.items.${item.id}.tags`, 'El número de tags no coincide con español.');
  }
});
```

- [ ] **Step 5: Implementa los paneles**

`studio/panels/best.js`: lista de casos con pestañas de idioma, campos de título, categoría, cliente, descripción y tags; selector de imagen de la biblioteca; año; botones añadir/quitar/subir/bajar. Al cambiar la imagen, actualiza `bestWorks[i].slug`; no hace falta tocar i18n.

`studio/panels/skills.js`:

- Tabla de herramientas: nombre, nivel (select 1–3), área (select de `skills.tools` + “Nueva área”).
- Tabla de IA: nombre, nivel, “nombre traducido” opcional (si se activa, pide ES/EN/PT).
- Soft skills: lista con etiquetas ES/EN/PT y añadir/quitar.
- Áreas: lista con etiquetas ES/EN/PT y añadir/quitar (bloquea si está en uso).
- Niveles: tres campos por idioma (`basic`, `intermediate`, `advanced`).

Para crear claves nuevas reutiliza `slugifyClient`/`uniqueSlugClient` de `studio/ops.js` (ya existen desde la Tarea 7). No importes `scripts/studio/paths.mjs` en el panel: depende de `node:path` y no funciona en el navegador.

- [ ] **Step 6: Ejecuta las pruebas y el checkpoint**

Run: `node --test tests/studio-best-skills.test.js`

Expected: PASS.

Run: `npm run studio`, abre Mejores y Skills.

Expected: añadir un caso aparece al final de la sección; cambiar la foto actualiza la vista previa; añadir una herramienta con área nueva no rompe los tres idiomas; quitar un área en uso se bloquea; las soft skills nuevas se ven en ES/EN/PT.

- [ ] **Step 7: Checkpoint**

Run: `npm test` y `npm run build`.

Expected: todo pasa. Anota en el ledger los casos y skills añadidos/eliminados en la prueba manual.

---

### Task 12: Inicio, Sobre mí, SEO y retrato del hero

**Files:**
- Modify: `scripts/studio/media.mjs` (`bumpPortraitVersion`, `savePortrait`)
- Modify: `scripts/studio/server.mjs` (ruta de retrato)
- Create: `studio/panels/home.js`
- Create: `studio/panels/about.js`
- Modify: `studio/panels/index.js`
- Modify: `studio/fields.js` (`titleField`)
- Test: `tests/studio-portrait.test.js`

**Interfaces:**
- Consumes: `i18n`, `site`, `index.html`.
- Produces: `bumpPortraitVersion(html, version)` → HTML con `?v=`; `savePortrait({root, buffer, now})` → `{version}`; `POST /api/portrait`; paneles Inicio y Sobre mí.

- [ ] **Step 1: Escribe las pruebas**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { bumpPortraitVersion, savePortrait } from '../scripts/studio/media.mjs';

const run = promisify(execFile);

test('bumpPortraitVersion actualiza todas las apariciones', () => {
  const html = '<link href="/img/portrait-1500.webp?v=4"><img src="/img/portrait-900.webp" srcset="/img/portrait-900.webp?v=4 900w, /img/portrait-1500.webp?v=4 1500w">';
  const next = bumpPortraitVersion(html, 5);
  assert.equal(next, '<link href="/img/portrait-1500.webp?v=5"><img src="/img/portrait-900.webp?v=5" srcset="/img/portrait-900.webp?v=5 900w, /img/portrait-1500.webp?v=5 1500w">');
});

test('savePortrait genera las dos variantes y sube la versión', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-portrait-'));
  await mkdir(join(root, 'assets', 'img'), { recursive: true });
  await writeFile(join(root, 'index.html'), '<img src="/img/portrait-900.webp?v=4">');
  const input = join(root, 'source.png');
  await run('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=blue@0.5:s=64x80:d=1', '-frames:v', '1', input]);
  const buffer = await readFile(input);

  const result = await savePortrait({ root, buffer, now: new Date(1760000000000) });
  assert.equal(result.version, 1760000000000);
  assert.ok((await stat(join(root, 'assets', 'img', 'portrait-900.webp'))).size > 100);
  assert.ok((await stat(join(root, 'assets', 'img', 'portrait-1500.webp'))).size > 100);
  const html = await readFile(join(root, 'index.html'), 'utf8');
  assert.match(html, /portrait-900\.webp\?v=1760000000000/);
});
```

- [ ] **Step 2: Ejecuta la prueba para ver que falla**

Run: `node --test tests/studio-portrait.test.js`

Expected: FAIL con `bumpPortraitVersion is not a function`.

- [ ] **Step 3: Implementa el retrato**

```js
// Añade solo lo que falte a los imports existentes de media.mjs.
// readFile/writeFile/mkdir/join y `run` ya están disponibles.

export function bumpPortraitVersion(html, version) {
  return String(html).replace(
    /(portrait-(?:900|1500)\.webp)(?:\?v=\d+)?/g,
    `$1?v=${version}`
  );
}

export async function savePortrait({ root, buffer, now = new Date() }) {
  const source = join(root, 'content', '.portrait-source.png');
  await mkdir(join(root, 'content'), { recursive: true });
  await mkdir(join(root, 'assets', 'img'), { recursive: true });
  await writeFile(source, buffer);

  const pending = [];
  try {
    for (const width of [900, 1500]) {
      const output = join(root, 'assets', 'img', `portrait-${width}.webp`);
      const temp = `${output}.tmp-${process.pid}.webp`;
      await run('ffmpeg', [
        '-y', '-loglevel', 'error',
        '-i', source,
        '-vf', `scale=${width}:-2`,
        '-c:v', 'libwebp',
        '-quality', '90',
        '-pix_fmt', 'yuva420p',
        '-compression_level', '6',
        temp,
      ]);
      pending.push([temp, output]);
    }
    for (const [temp, output] of pending) await rename(temp, output);
  } catch (error) {
    for (const [temp] of pending) await rm(temp, { force: true });
    throw error;
  }

  const version = now.getTime();
  const indexPath = join(root, 'index.html');
  const html = await readFile(indexPath, 'utf8');
  await writeFile(indexPath, bumpPortraitVersion(html, version));
  return { version };
}
```

- [ ] **Step 4: Añade la ruta**

```js
if (url.pathname === '/api/portrait' && req.method === 'POST') {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 20 * 1024 * 1024) return send(res, 413, { error: 'PNG demasiado grande.' });
    chunks.push(chunk);
  }
  const result = await savePortrait({ root, buffer: Buffer.concat(chunks) });
  return send(res, 200, result);
}
```

- [ ] **Step 5: Añade el campo de título en dos líneas**

`studio/fields.js`:

```js
import { splitTitle, composeTitle } from './state.js';

export function titleField({ value, onChange, label = 'Título' }) {
  const parts = splitTitle(value);
  const wrapper = document.createElement('fieldset');
  wrapper.className = 'field';
  wrapper.innerHTML = `<legend>${label}</legend>`;
  const line1 = textField({ label: 'Línea 1', value: parts.line1, onChange: (next) => onChange(composeTitle(next, line2.input.value)) });
  const line2 = textField({ label: 'Línea 2 (énfasis)', value: parts.line2, onChange: (next) => onChange(composeTitle(line1.input.value, next)) });
  wrapper.append(line1, line2);
  return wrapper;
}
```

`textField` debe exponer el `input` en el nodo devuelto (`wrapper.input = input`) para que `titleField` lea el valor actual. Ajusta `textField` para asignar `wrapper.input = input`.

- [ ] **Step 6: Implementa el panel Inicio**

Secciones del panel:

1. **Hero**: `hero.label`, `hero.rolesText`, `hero.available`, `hero.lineSmall`, `hero.lineBig`, `hero.scroll`. (`hero.titleAria` y `hero.portraitAlt` son aria fija: no se editan.)
2. **Marquesina**: `marquee.roles` como lista de chips.
3. **Navegación**: `nav.work`, `nav.services`, `nav.best`, `nav.skills`, `nav.about`, `nav.contact`, `nav.talk`, `nav.foot`.
4. **SEO**: `meta.title`, `meta.description`, `meta.ogTitle`, `meta.ogDescription`, con contadores y avisos.
5. **Pie**: `footer.mid`, `footer.backToTop`.
6. **Retrato**: vista previa de `/img/portrait-900.webp`, botón para subir PNG, aviso de transparencia.

Estructura de edición por idioma: una barra `languageTabs` que cambia `lang` y vuelve a pintar. Cada `textField` llama a:

```js
ctx.store.update('i18n', (i18n) => {
  i18n[lang].hero.label = value;
});
```

Para los títulos con `<em>`, usa `titleField` y actualiza `titleHtml`.

Para cada campo, pasa `status` y `onCopy` a `textField` cuando el idioma no sea ES:

```js
const esValue = ctx.store.get().i18n.es.hero.label;
const current = ctx.store.get().i18n[lang].hero.label;
field.append(textField({
  label: 'Etiqueta',
  value: current,
  status: lang === 'es' ? 'fuente' : current === esValue ? 'pendiente' : 'traducido',
  onCopy: lang === 'es' ? null : () => esValue,
  onChange: (value) => ctx.store.update('i18n', (i18n) => { i18n[lang].hero.label = value; }),
}));
```

Replica el patrón en el resto de paneles con textos. `status` es solo informativo; el guardado no se bloquea por una traducción pendiente.

Usa `chipsField` para `marquee.roles`, los tags de servicios y casos y las soft skills. `onChange` recibe un array nuevo; guárdalo con `store.update` (no mutando el array del estado).

El retrato usa:

```js
const { version } = await ctx.api.uploadPortrait(file);
ctx.store.update('site', (site) => { site.portrait = { version }; });
ctx.toast('Retrato actualizado.');
ctx.refreshPreview();
```

`api.uploadPortrait(file)`:

```js
uploadPortrait(file) {
  return request('/api/portrait', {
    method: 'POST',
    headers: { 'x-filename': encodeURIComponent(file.name) },
    body: file,
  });
},
```

- [ ] **Step 7: Implementa el panel Sobre mí**

Campos: `about.eyebrow`, `about.titleHtml` (titleField), `about.caption`, `about.paragraphs` (cuatro textareas), `about.stats.experience`, `about.stats.projects`, `about.stats.clients`, y los tres pilares (`editorial`, `process`, `punctual`: title + text). Además, las cifras de `site.stats` (valor y sufijo) con un formulario por fila. `about.imageAlt` es aria fija: no se edita.

Reutiliza el patrón de Inicio: pestañas de idioma para textos; las cifras son globales y no cambian por idioma.

- [ ] **Step 8: Ejecuta las pruebas y el checkpoint**

Run: `node --test tests/studio-portrait.test.js`

Expected: PASS.

Run: `npm run studio`, abre Inicio y Sobre mí.

Expected: editar el título parte 1/2 se ve en la vista previa; subir un PNG actualiza el retrato sin recorte y cambia `?v=` en `index.html`; los textos de Sobre mí y las cifras se guardan; la versión vieja no queda en caché tras recargar.

- [ ] **Step 9: Checkpoint**

Run: `npm test` y `npm run build`.

Expected: todo pasa. Revisa que `index.html` no acumule `?v=` duplicados.

---

### Task 13: Contacto y CV

**Files:**
- Modify: `scripts/studio/media.mjs` (`saveCv`, `saveInstagramQr`)
- Create: `scripts/studio/qr.mjs`
- Modify: `scripts/studio/server.mjs` (rutas de CV y QR)
- Create: `studio/panels/contact.js`
- Create: `studio/panels/cv.js`
- Modify: `studio/panels/index.js`
- Modify: `scripts/make-qr.mjs` (usar `content/site.json` y el render compartido)
- Modify: `assets/sw.js` (no cachear SVG: el QR cambia en la misma URL)
- Test: `tests/studio-cv.test.js`

**Interfaces:**
- Consumes: `site.json`, textos de contacto.
- Produces: `saveCv({root,lang,buffer})` → `{path,name,bytes}`; `saveInstagramQr({root,url})` → `{path}`; `renderInstagramQr(url)`; `POST /api/upload?kind=cv&lang=es`; `POST /api/qr`; paneles Contacto y CV.

- [ ] **Step 1: Escribe las pruebas**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { saveCv } from '../scripts/studio/media.mjs';

const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');

test('saveCv guarda el PDF con nombre estable por idioma', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-cv-'));
  await mkdir(join(root, 'assets', 'cv'), { recursive: true });
  const result = await saveCv({ root, lang: 'en', buffer: pdf });
  assert.equal(result.path, '/cv/CV-DIEGOTVISUALS-EN.pdf');
  assert.equal(result.name, 'CV-DIEGOTVISUALS-EN.pdf');
  const saved = await readFile(join(root, 'assets', 'cv', 'CV-DIEGOTVISUALS-EN.pdf'));
  assert.equal(saved.subarray(0, 5).toString(), '%PDF-');
});

test('saveCv rechaza archivos que no son PDF', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-cv-'));
  await mkdir(join(root, 'assets', 'cv'), { recursive: true });
  await assert.rejects(() => saveCv({ root, lang: 'es', buffer: Buffer.from('hola') }), /PDF/);
});

test('saveCv rechaza un idioma desconocido', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-cv-'));
  await mkdir(join(root, 'assets', 'cv'), { recursive: true });
  await assert.rejects(() => saveCv({ root, lang: 'fr', buffer: pdf }), /idioma/i);
});
```

- [ ] **Step 2: Ejecuta la prueba para ver que falla**

Run: `node --test tests/studio-cv.test.js`

Expected: FAIL con `saveCv is not a function`.

- [ ] **Step 3: Implementa `saveCv`**

```js
const CV_NAMES = {
  es: 'CV-DIEGOTVISUALS.pdf',
  en: 'CV-DIEGOTVISUALS-EN.pdf',
  pt: 'CV-DIEGOTVISUALS-PT.pdf',
};

export async function saveCv({ root, lang, buffer, now = new Date() }) {
  if (!CV_NAMES[lang]) throw new Error('Idioma de CV desconocido.');
  if (buffer.subarray(0, 5).toString() !== '%PDF-') throw new Error('El archivo no es un PDF válido.');
  if (buffer.length > 20 * 1024 * 1024) throw new Error('El PDF supera 20 MB.');

  const name = CV_NAMES[lang];
  const dir = join(root, 'assets', 'cv');
  const target = join(dir, name);
  await mkdir(dir, { recursive: true });

  // El CV anterior se conserva en la papelera antes de sobrescribirlo.
  const previous = await readFile(target).catch(() => null);
  if (previous) {
    const id = timestamp(now);
    const trashDir = join(root, 'content', '.trash', id);
    const saved = join(trashDir, 'assets', 'cv', name);
    await mkdir(dirname(saved), { recursive: true });
    await writeFile(saved, previous);
    await writeFile(
      join(trashDir, 'manifest.json'),
      JSON.stringify({
        id,
        createdAt: now.toISOString(),
        items: [{ from: `assets/cv/${name}`, to: `${TRASH}/${id}/assets/cv/${name}` }],
      }, null, 2)
    );
  }

  const temp = `${target}.tmp-${process.pid}`;
  await writeFile(temp, buffer);
  await rename(temp, target);
  return { path: `/cv/${name}`, name, bytes: buffer.length };
}
```

`scripts/studio/qr.mjs`:

```js
import QRCode from 'qrcode';

const BADGE = `
  <rect x="14.85" y="14.85" width="7.3" height="7.3" rx="1.8" fill="#c7d7d9"/>
  <rect x="16.75" y="16.75" width="3.5" height="3.5" rx="0.95" fill="none" stroke="#0d0d0d" stroke-width="0.34"/>
  <circle cx="18.5" cy="18.5" r="0.88" fill="none" stroke="#0d0d0d" stroke-width="0.34"/>
  <circle cx="19.82" cy="17.18" r="0.24" fill="#0d0d0d"/>
`;

export async function renderInstagramQr(url) {
  const svg = await QRCode.toString(url, {
    type: 'svg',
    errorCorrectionLevel: 'H',
    margin: 0,
    width: 1024,
    color: { dark: '#0d0d0dff', light: '#00000000' },
  });
  return svg.replace('</svg>', `${BADGE}</svg>`);
}
```

Añade a `media.mjs`:

```js
import { renderInstagramQr } from './qr.mjs';

export async function saveInstagramQr({ root, url }) {
  const svg = await renderInstagramQr(url);
  const output = join(root, 'assets', 'img', 'qr-instagram.svg');
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, svg, 'utf8');
  return { path: '/img/qr-instagram.svg' };
}
```

Refactoriza `scripts/make-qr.mjs` para leer `content/site.json` y usar `renderInstagramQr`, de modo que `npm run qr` y el estudio generen exactamente el mismo SVG.

- [ ] **Step 4: Añade la ruta**

```js
if (url.pathname === '/api/upload' && req.method === 'POST' && url.searchParams.get('kind') === 'cv') {
  const lang = url.searchParams.get('lang');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 20 * 1024 * 1024) return send(res, 413, { error: 'PDF demasiado grande.' });
    chunks.push(chunk);
  }
  const result = await saveCv({ root, lang, buffer: Buffer.concat(chunks) });
  return send(res, 200, result);
}

if (url.pathname === '/api/qr' && req.method === 'POST') {
  const body = await readJsonBody(req);
  const target = typeof body.url === 'string' && /^https?:\/\//i.test(body.url) ? body.url : null;
  if (!target) return send(res, 400, { error: 'URL de Instagram inválida.' });
  return send(res, 200, await saveInstagramQr({ root, url: target }));
}
```

En `assets/sw.js`, quita `svg` del regex `MEDIA` (`/\.(avif|webp|jpe?g|png|mp4)$/i`) para que un QR regenerado en la misma URL no se sirva desde la caché. Los SVG son pequeños y no necesitan cache-first.

- [ ] **Step 5: Implementa el panel Contacto**

Campos globales: `site.name`, `initials`, `city`, `available` (checkbox), `email`, `phoneLabel`, `phoneHref`, `whatsapp`, `whatsappLabel`, `instagram`, `instagramLabel`.

Textos por idioma: `contact.eyebrow`, `contact.titleHtml` (titleField), `contact.label`, `contact.note`, `contact.downloadCv`, `contact.qrLabel`, `contact.qrText`, `contact.cards.*`, `contact.marquee`. `contact.qrAlt` es aria fija: no se edita.

Muestra validación en vivo: email, URLs y `tel:`; no deja guardar con errores (el servidor los devuelve). Añade un botón “Abrir Instagram” y “Abrir WhatsApp” para comprobar los enlaces, y otro “Regenerar QR de Instagram” que llama a `api.regenerateQr(site.instagram)` con la URL actual del formulario (aunque no esté guardada) y avisa de que el SVG ya está actualizado.

```js
regenerateQr: (url) => request('/api/qr', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ url }),
}),
```

- [ ] **Step 6: Implementa el panel CV**

Tres tarjetas (ES/EN/PT) con nombre, peso, fecha y enlace “Ver PDF”. Botón “Subir / Reemplazar” por idioma:

```js
const result = await ctx.api.uploadCv(file, lang);
ctx.store.update('site', (site) => {
  site.cv[lang] = result.path;
  site.cvName[lang] = result.name;
});
ctx.toast('CV actualizado. Guarda para publicarlo.');
```

`api.uploadCv(file, lang)`:

```js
uploadCv(file, lang) {
  return request(`/api/upload?kind=cv&lang=${lang}`, {
    method: 'POST',
    headers: { 'x-filename': encodeURIComponent(file.name) },
    body: file,
  });
},
```

- [ ] **Step 7: Ejecuta las pruebas y el checkpoint**

Run: `node --test tests/studio-cv.test.js`

Expected: PASS.

Run: `npm run studio`, abre Contacto y CV.

Expected: cambiar el email y el teléfono se refleja en la vista previa al guardar; un email inválido bloquea con mensaje; subir los tres PDFs actualiza los enlaces de descarga; el PDF viejo se reemplaza por el nuevo.

- [ ] **Step 8: Checkpoint**

Run: `npm test` y `npm run build`.

Expected: todo pasa; `dist/cv/` contiene los tres PDFs actualizados.

---

### Task 14: Ajustes, cobertura, copias y papelera

**Files:**
- Modify: `studio/state.js` (`sectionCoverage`)
- Modify: `studio/api.js` (backups, trash)
- Create: `studio/panels/settings.js`
- Modify: `studio/panels/index.js`
- Modify: `scripts/studio/server.mjs` (diagnóstico)
- Test: `tests/studio-coverage.test.js`

**Interfaces:**
- Consumes: `listBackups`, `restoreBackup`, `listTrash`, `restoreTrash`, `emptyTrash`.
- Produces: `sectionCoverage(i18n)` → `[{ section, es, en, pt }]`; `findOrphanMedia({ root, content })` → `string[]`; `cleanOrphanMedia({ root, content })` → `{ trashId, moved }`; panel Ajustes; `GET /api/diagnostics`; `POST /api/media/clean`; `POST /api/library/refresh`.

- [ ] **Step 1: Escribe la prueba**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { sectionCoverage } from '../studio/state.js';

test('sectionCoverage agrupa por sección', () => {
  const i18n = {
    es: { hero: { a: 'Hola' }, nav: { b: 'Ir' } },
    en: { hero: { a: 'Hello' }, nav: { b: 'Go' } },
    pt: { hero: { a: 'Olá' }, nav: { b: 'Ir' } },
  };
  const result = sectionCoverage(i18n);
  assert.deepEqual(result.map((row) => row.section), ['hero', 'nav']);
  assert.equal(result[0].en.translated, 1);
  assert.equal(result[1].pt.pending, 1);
});
```

- [ ] **Step 2: Ejecuta la prueba para ver que falla**

Run: `node --test tests/studio-coverage.test.js`

Expected: FAIL con `sectionCoverage is not a function`.

- [ ] **Step 3: Implementa `sectionCoverage`**

```js
export function sectionCoverage(i18n) {
  return Object.keys(i18n.es ?? {}).map((section) => ({
    section,
    ...coverage({
      es: i18n.es[section],
      en: i18n.en?.[section] ?? {},
      pt: i18n.pt?.[section] ?? {},
    }),
  }));
}
```

- [ ] **Step 4: Añade el diagnóstico al servidor**

```js
import { execFile } from 'node:child_process';

function toolAvailable(command) {
  return new Promise((resolve) => {
    execFile(command, ['-version'], (error) => resolve(!error));
  });
}

if (url.pathname === '/api/diagnostics' && req.method === 'GET') {
  const [ffmpeg, ffprobe] = await Promise.all([toolAvailable('ffmpeg'), toolAvailable('ffprobe')]);
  return send(res, 200, {
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    ffmpeg,
    ffprobe,
    cwd: root,
  });
}

if (url.pathname === '/api/media/clean' && req.method === 'POST') {
  const { content } = await readContent(root);
  return send(res, 200, await cleanOrphanMedia({ root, content }));
}

if (url.pathname === '/api/library/refresh' && req.method === 'POST') {
  const result = await syncLibrary({
    sourceDir: join(root, 'FOTOS PARA LA GALERIA DE IMAGENES'),
    outDir: join(root, 'assets', 'img', 'works'),
    libraryFile: join(root, 'content', 'library.json'),
    probe,
    encode: encodeImage,
  });
  return send(res, 200, { images: result.images.length, encoded: result.encoded.length });
}
```

Añade a `media.mjs`:

```js
export async function findOrphanMedia({ root, content }) {
  const referenced = new Set();
  const add = (value) => {
    if (value) referenced.add(`assets/${String(value).replace(/^\//, '')}`);
  };
  (content.reels ?? []).forEach((reel) => {
    add(reel.src);
    add(reel.poster);
  });
  (content.services ?? []).forEach((service) => {
    (service.media ?? []).forEach((media) => {
      if (media.type === 'video') {
        add(media.src);
        add(media.poster);
      }
    });
  });
  let library = { images: [] };
  try {
    library = JSON.parse(await readFile(join(root, 'content', 'library.json'), 'utf8'));
  } catch {}
  library.images.forEach((image) => {
    (image.widths ?? []).forEach((width) => {
      (image.formats ?? []).forEach((format) => {
        referenced.add(`assets/img/works/${image.slug}-${width}.${format}`);
      });
    });
  });

  const orphans = [];
  for (const dir of ['assets/video', 'assets/img/works']) {
    const files = await readdir(join(root, dir)).catch(() => []);
    for (const file of files) {
      const relativePath = `${dir}/${file}`;
      if (!referenced.has(relativePath)) orphans.push(relativePath);
    }
  }
  return orphans;
}

export async function cleanOrphanMedia({ root, content, now = new Date() }) {
  const orphans = await findOrphanMedia({ root, content });
  if (!orphans.length) return { trashId: null, moved: [] };

  const id = timestamp(now);
  const trashDir = join(root, TRASH, id);
  for (const relativePath of orphans) {
    await move(join(root, relativePath), join(trashDir, relativePath));
  }
  await writeFile(
    join(trashDir, 'manifest.json'),
    JSON.stringify({
      id,
      createdAt: now.toISOString(),
      items: orphans.map((relativePath) => ({
        from: relativePath,
        to: `${TRASH}/${id}/${relativePath}`,
      })),
    }, null, 2)
  );
  return { trashId: id, moved: orphans };
}
```

- [ ] **Step 5: Amplía el cliente API**

```js
backups: () => request('/api/backups'),
restoreBackup: (id) => request('/api/backups/restore', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ id }),
}),
trash: () => request('/api/trash'),
restoreTrash: (id) => request('/api/trash/restore', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ id }),
}),
emptyTrash: () => request('/api/trash/empty', { method: 'POST' }),
diagnostics: () => request('/api/diagnostics'),
cleanMedia: () => request('/api/media/clean', { method: 'POST' }),
refreshLibrary: () => request('/api/library/refresh', { method: 'POST' }),
```

Añade también las rutas `GET /api/backups` y `POST /api/backups/restore` al servidor (usan `listBackups` y `restoreBackup`).

- [ ] **Step 6: Implementa el panel Ajustes**

Bloques:

1. **Diagnóstico**: Node, sistema, ffmpeg/ffprobe con check verde/rojo; si falta ffmpeg, muestra un banner y deshabilita subir imagen/reel/retrato y regenerar biblioteca. El resto (textos, contacto, CV y ZIP) sigue funcionando.
2. **Cobertura de traducciones**: tabla por sección con `traducido / total` y `pendientes` para EN/PT; clic en una fila lleva al panel correspondiente.
3. **Copias**: lista de `backups` con fecha, archivos y botón Restaurar (confirmación). Restaurar recarga el estudio.
4. **Papelera**: lista de `trash` con fecha y elementos; botones Restaurar y Vaciar papelera. Vaciar exige escribir `VACIAR` en un prompt.
5. **Mantenimiento**: “Regenerar biblioteca” (`api.refreshLibrary()`), “Limpiar medios huérfanos” (`api.cleanMedia()`), “Abrir carpeta del proyecto” y “Abrir Netlify Drop”.

`Limpiar medios huérfanos` recorre `assets/video` y `assets/img/works`, compara con las referencias de `content/reels.json`, `content/services.json`, `content/works.json` y `content/best-works.json`, y mueve a `content/.trash/<timestamp>/` solo los archivos que ya no usa nadie. Muestra la lista antes de mover y nunca toca los archivos referenciados. Exige guardar antes (si hay cambios sin guardar, el botón se deshabilita) para no confundir lo que está en memoria con lo que está en disco.

Mapeo sección → panel:

```js
const PANEL_BY_SECTION = {
  meta: 'inicio', nav: 'inicio', hero: 'inicio', marquee: 'inicio', footer: 'inicio',
  work: 'trabajo', reels: 'reels', services: 'servicios', best: 'mejores',
  skills: 'skills', about: 'about', contact: 'contacto', language: null, worksAlts: 'trabajo',
};
```

- [ ] **Step 7: Ejecuta las pruebas y el checkpoint**

Run: `node --test tests/studio-coverage.test.js`

Expected: PASS.

Run: `npm run studio`, abre Ajustes.

Expected: la cobertura muestra pendientes reales; crear una copia guardando y restaurarla recupera el valor anterior; la papelera lista lo borrado en la Tarea 8 y se puede restaurar o vaciar; el diagnóstico detecta ffmpeg.

- [ ] **Step 8: Checkpoint**

Run: `npm test` y `npm run build`.

Expected: todo pasa. Anota en el ledger el número de copias y el estado de la papelera.

---

### Task 15: Revisar, compilar, ZIP y vista previa compilada

**Files:**
- Create: `scripts/studio/publish.mjs`
- Create: `tests/studio-publish.test.js`
- Modify: `scripts/studio/server.mjs` (rutas de check/build/reveal/preview)
- Modify: `studio/studio.js` (botones Revisar y Generar ZIP)
- Modify: `studio/panels/settings.js` (bloque de publicación)
- Modify: `studio/api.js`

**Interfaces:**
- Consumes: `validateContent`, `readContent`, Vite y `tar.exe`.
- Produces: `buildArgs`, `tarArgs`, `createZip`, `buildSite`, `publish`, `previewArgs`; rutas `/api/check`, `/api/build`, `/api/reveal`, `/api/preview/start`, `/api/preview/stop`.

- [ ] **Step 1: Escribe las pruebas**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tarArgs, createZip, previewArgs } from '../scripts/studio/publish.mjs';

const run = promisify(execFile);

test('tarArgs comprime el contenido de dist con rutas internas', () => {
  const args = tarArgs({ distDir: 'C:/proyecto/dist', zipPath: 'C:/proyecto/publish/x.zip' });
  assert.deepEqual(args, ['-a', '-c', '-f', 'C:/proyecto/publish/x.zip', '-C', 'C:/proyecto/dist', '.']);
});

test('createZip genera un ZIP legible y cuenta entradas', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-zip-'));
  const dist = join(root, 'dist');
  await mkdir(join(dist, 'assets'), { recursive: true });
  await writeFile(join(dist, 'index.html'), '<h1>hola</h1>');
  await writeFile(join(dist, 'assets', 'app.js'), 'console.log(1)');
  const zipPath = join(root, 'publish', 'portafolio.zip');

  const result = await createZip({ distDir: dist, zipPath });
  assert.ok(result.bytes > 0);
  assert.ok(result.entries >= 2);

  const list = await run('tar.exe', ['-tf', zipPath]);
  assert.match(list.stdout, /index\.html/);
  assert.match(list.stdout, /assets\/app\.js/);
});

test('previewArgs usa el puerto estricto', () => {
  assert.deepEqual(previewArgs({ port: 4174 }), ['preview', '--port', '4174', '--strictPort']);
});
```

- [ ] **Step 2: Ejecuta la prueba para ver que falla**

Run: `node --test tests/studio-publish.test.js`

Expected: FAIL con `tarArgs is not a function`.

- [ ] **Step 3: Implementa `publish.mjs`**

```js
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { zipName } from './paths.mjs';

const run = promisify(execFile);

export function buildArgs({ root }) {
  return [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'build'];
}

export function tarArgs({ distDir, zipPath }) {
  return ['-a', '-c', '-f', zipPath, '-C', distDir, '.'];
}

export function previewArgs({ port = 4174 } = {}) {
  return ['preview', '--port', String(port), '--strictPort'];
}

export async function createZip({ distDir, zipPath, tar = 'tar.exe' }) {
  await mkdir(dirname(zipPath), { recursive: true });
  await run(tar, tarArgs({ distDir, zipPath }));
  const bytes = (await stat(zipPath)).size;
  const listing = await run(tar, ['-tf', zipPath]);
  const entries = listing.stdout.trim().split(/\r?\n/).filter(Boolean).length;
  return { zipPath, bytes, entries };
}

export async function buildSite({ root, runBuild = run }) {
  const started = Date.now();
  await runBuild(process.execPath, buildArgs({ root }), {
    cwd: root,
    maxBuffer: 10 * 1024 * 1024,
  });
  return { durationMs: Date.now() - started };
}

export async function publish({ root, now = new Date(), runBuild }) {
  const build = await buildSite({ root, runBuild });
  const zip = await createZip({
    distDir: join(root, 'dist'),
    zipPath: join(root, 'publish', zipName(now)),
  });
  return { ...build, ...zip };
}
```

- [ ] **Step 4: Añade las rutas**

```js
import { execFile } from 'node:child_process';
import { spawn } from 'node:child_process';
import { publish, previewArgs } from './publish.mjs';
import { assertInside } from './paths.mjs';

let previewProcess = null;

if (url.pathname === '/api/check' && req.method === 'POST') {
  const { content, library } = await readContent(root);
  const validation = validateContent({ content, library, fileExists });
  const tests = await new Promise((resolve) => {
    execFile(process.execPath, ['--test'], { cwd: root, timeout: 180000, maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
      resolve({ ok: !error, stdout, stderr });
    });
  });
  return send(res, 200, { ...validation, tests });
}

if (url.pathname === '/api/build' && req.method === 'POST') {
  const result = await publish({ root });
  return send(res, 200, result);
}

if (url.pathname === '/api/reveal' && req.method === 'POST') {
  const body = await readJsonBody(req);
  const target = assertInside(join(root, 'publish'), join(root, 'publish', body.name));
  execFile('explorer.exe', ['/select,', target]);
  return send(res, 200, { ok: true });
}

if (url.pathname === '/api/preview/start' && req.method === 'POST') {
  if (previewProcess) return send(res, 200, { url: 'http://127.0.0.1:4174' });
  previewProcess = spawn(process.execPath, [
    join(root, 'node_modules', 'vite', 'bin', 'vite.js'),
    ...previewArgs({ port: 4174 }),
  ], { cwd: root, stdio: 'ignore' });
  previewProcess.on('exit', () => { previewProcess = null; });
  return send(res, 200, { url: 'http://127.0.0.1:4174' });
}

if (url.pathname === '/api/preview/stop' && req.method === 'POST') {
  previewProcess?.kill();
  previewProcess = null;
  return send(res, 200, { stopped: true });
}
```

Añade las rutas `GET /api/backups` y `POST /api/backups/restore` de la Tarea 14 si aún no están.

- [ ] **Step 5: Conecta los botones del shell**

En `studio.js`, tras cargar:

```js
const checkButton = document.querySelector('#check');
const buildButton = document.querySelector('#build');
checkButton.disabled = false;
buildButton.disabled = false;

checkButton.addEventListener('click', async () => {
  checkButton.disabled = true;
  try {
    const result = await api.check();
    showReport(result);
  } finally {
    checkButton.disabled = false;
  }
});

buildButton.addEventListener('click', async () => {
  buildButton.disabled = true;
  try {
    const result = await api.build();
    toast(`ZIP listo: ${result.zipPath}`);
    showBuild(result);
  } catch (error) {
    toast(`Build falló: ${error.message}`);
  } finally {
    buildButton.disabled = false;
  }
});
```

`showReport` abre un `<dialog>` con:

- Errores: lista con enlace al panel (`data-panel`).
- Avisos: lista.
- Tests: `ok ? 'Todos pasan' : 'Fallaron'` y un `<pre>` con la salida si falla.

`showBuild` muestra tamaño, entradas, duración y botones:

```js
<button data-reveal="...">Abrir carpeta</button>
<a href="https://app.netlify.com/drop" target="_blank" rel="noopener">Abrir Netlify Drop</a>
<button data-preview>Ver compilado</button>
```

`api.check`, `api.build`, `api.reveal`:

```js
check: () => request('/api/check', { method: 'POST' }),
build: () => request('/api/build', { method: 'POST' }),
reveal: (name) => request('/api/reveal', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ name }),
}),
startPreview: () => request('/api/preview/start', { method: 'POST' }),
stopPreview: () => request('/api/preview/stop', { method: 'POST' }),
```

- [ ] **Step 6: Ejecuta las pruebas**

Run: `node --test tests/studio-publish.test.js`

Expected: PASS. Si `tar.exe` no está en el PATH, el mensaje debe indicar que se requiere Windows 10+.

- [ ] **Step 7: Checkpoint manual**

Run: `npm run studio`.

1. Pulsa **Revisar**: debe mostrar errores/avisos y el resultado de los tests.
2. Pulsa **Generar ZIP**: espera el build y comprueba `publish/portafolio-netlify-*.zip`.
3. Abre el ZIP y verifica que **no** contiene `studio/`, `content/`, `scripts/`, `tests/` ni `docs/`.
4. Pulsa **Abrir carpeta** y **Ver compilado**; el sitio compilado debe verse igual.
5. Detén la vista previa compilada.

- [ ] **Step 8: Checkpoint**

Run: `npm test`.

Expected: todas las pruebas pasan. Anota tamaño, entradas y duración del ZIP.

---

### Task 16: Verificación de extremo a extremo, documentación y entrega

**Files:**
- Create: `docs/studio.md`
- Create: `ABRIR ESTUDIO.bat`
- Modify: `README.md`
- Modify: `docs/deploy-netlify.md`
- Modify: `docs/superpowers/plans/2026-11-15-studio-contenido-local.md` (marcar tareas)
- Test: manual con Playwright/Chrome + `npm test` + `npm run build`

**Interfaces:**
- Consumes: todo lo anterior.
- Produces: documentación, acceso de doble clic, ZIP final y verificación del sitio.

- [ ] **Step 1: Crea el acceso de doble clic**

`ABRIR ESTUDIO.bat`:

```bat
@echo off
cd /d "%~dp0"
call npm run studio
pause
```

- [ ] **Step 2: Documenta el estudio**

`docs/studio.md` debe incluir, en español:

- Requisitos: Node 24, ffmpeg/ffprobe, Windows 10+.
- Cómo abrir: doble clic en `ABRIR ESTUDIO.bat` o `npm run studio`.
- Mapa de secciones y qué se puede editar.
- Cómo añadir fotos, reels, CV, retrato, contacto y regenerar el QR de Instagram.
- Guardar, deshacer, copias y papelera.
- Mantenimiento: regenerar biblioteca, limpiar medios huérfanos, restaurar copias y vaciar la papelera.
- Revisar y publicar (ZIP + Netlify Drop).
- Qué no edita: layout, CSS, PDFs por dentro, recorte de video (los reels deben subirse ya verticales).
- Problemas: puerto ocupado, ffmpeg ausente, conflicto de archivo, caché del service worker, ZIP bloqueado por otro programa. Si vuelves a subir una foto eliminada con el mismo nombre, usa otro nombre o fuerza recarga (Ctrl+F5) para evitar la caché del service worker.
- Dónde están los datos (`content/`), los medios (`assets/`), las copias (`content/.backups/`) y la papelera (`content/.trash/`). `assets/` es el `publicDir`, por eso nada de eso se guarda ahí.

- [ ] **Step 3: Actualiza README y despliegue**

En `README.md`, añade una sección “Editor local” con el comando y un enlace a `docs/studio.md`. Sustituye la referencia a `scripts/works-manifest.json` por `content/library.json` y explica que `assets/` es el `publicDir` (por eso la papelera vive en `content/.trash`). Actualiza las instrucciones de “añadir una foto” para que apunten al estudio, no a editar `works.js` a mano.

En `docs/deploy-netlify.md`, añade:

- El contenido vive en `content/` y se compila dentro del bundle; no se publica como carpeta.
- `studio/` no forma parte de `dist/`.
- El ZIP se genera en `publish/` y debe contener 580+ archivos y ~73–76 MB (las 18 variantes nuevas de servicios compensan en parte las 8 variantes 800/1200 que se retiran).
- Checklist: revisar, generar ZIP, comprobar que no aparece `studio/`, subir a Netlify Drop, probar ES/EN/PT.

- [ ] **Step 4: Verificación funcional con navegador**

Arranca `npm run studio` y usa Playwright/Chrome para recorrer:

1. **Trabajo**: añadir 2 fotos, reordenar, cambiar categoría, editar alt ES/EN/PT, guardar, recargar y comprobar orden y alts.
2. **Biblioteca**: comprobar usos; borrar una imagen libre; restaurarla desde Ajustes; borrar una usada y ver el bloqueo.
3. **Reels**: subir un clip corto, cambiar título/categoría, reordenar, guardar, recargar; comprobar `?v=` nuevo y reproducción.
4. **Servicios**: añadir una imagen, reordenar medios, cambiar un texto, rotación inválida bloquea.
5. **Mejores/Skills**: añadir un caso y una soft skill; comprobar los tres idiomas.
6. **Inicio/Sobre mí**: editar título en dos líneas, SEO y cifras; subir retrato y comprobar `?v=`.
7. **Contacto/CV**: cambiar email/teléfono; subir los tres PDFs y descargarlos.
8. **Ajustes**: cobertura, copia, restauración, papelera y diagnóstico.
9. **Publicar**: Revisar, Generar ZIP, Ver compilado.

Expected: 0 errores de consola, 0 respuestas 404 en medios, y el sitio compilado se ve igual en ES/EN/PT.

- [ ] **Step 5: Prueba de teclado y tamaños**

- Tab por toda la barra y la navegación; foco visible.
- Ctrl+S guarda; Ctrl+Z deshace.
- Diálogos cierran con Escape.
- A 1366×768 y 1920×1080 el panel es usable; la vista previa se oculta sin romper.
- `prefers-reduced-motion` no afecta al estudio (no usa animaciones críticas).

- [ ] **Step 6: Verifica el build y el ZIP final**

Run: `npm test`

Expected: todas las pruebas pasan.

Run: `npm run build`

Expected: `dist/` con 580+ archivos y ~73–76 MB, sin `content/`, `studio/`, `scripts/`, `tests/` ni `docs/`.

Run: `npm run studio` → Generar ZIP.

Expected: `publish/portafolio-netlify-*.zip` con rutas `/`, sin `studio/`, `content/`, `scripts/`, `tests/` ni `docs/`.

Comprueba:

```bash
tar.exe -tf publish/portafolio-netlify-*.zip | Select-String "studio/|content/|scripts/|tests/|docs/"
```

Expected: sin resultados.

- [ ] **Step 7: Actualiza el ledger**

Anota: pruebas totales, tamaño del ZIP, número de entradas, fecha, matriz ES/EN/PT, y cualquier diferencia visual aceptada. No hay commit.

---

### Task 17: Limpieza final y cierre

**Files:**
- Modify: `scripts/optimize-services.mjs` (mover a `scripts/legacy/` o marcar obsoleto)
- Modify: `content/services.json` (verificar que no queden `number`/`tagCount`)
- Modify: `docs/superpowers/plans/2026-11-15-studio-contenido-local.md` (checkbox final)
- Test: `npm test`, `npm run build`, ZIP

**Interfaces:**
- Consumes: todo.
- Produces: proyecto limpio y entregable.

- [ ] **Step 1: Retira el pipeline obsoleto de servicios**

Mueve `scripts/optimize-services.mjs` a `scripts/legacy/optimize-services.mjs` y añade una cabecera:

```js
/**
 * OBSOLETO: las imágenes de servicios usan la biblioteca única (1000 px).
 * Se conserva solo como referencia histórica.
 */
```

No borres las variantes 800/1200 de `assets/img/services/`: muévelas a `content/legacy/services/` para que dejen de publicarse (recuerda que `assets/` es el `publicDir`). Actualiza `package.json`: elimina el script `services` (ya no se usa) y deja `optimize` como única vía de regenerar variantes.

- [ ] **Step 2: Retira el manifiesto obsoleto**

Mueve `scripts/works-manifest.json` a `scripts/legacy/works-manifest.json` con una cabecera que explique que la fuente actual es `content/library.json`. Sus 89 entradas ya no coinciden con la galería y no deben usarse.

- [ ] **Step 3: Revisa el contenido migrado**

Comprueba que `content/services.json` no tiene `number` ni `tagCount` y que `js/data/services.js` los deriva. Ejecuta `npm test`; la prueba de diccionarios debe seguir pasando.

- [ ] **Step 4: Revisa el árbol final**

Ejecuta:

```bash
Get-ChildItem -Recurse -File content,studio,scripts | Select-Object FullName
```

Expected: no hay archivos temporales (`*.tmp-*`), ni `content/.tmp/`, ni copias dentro de `studio/`.

- [ ] **Step 5: Verifica el sitio publicado una última vez**

Run: `npm run build` y abre `dist/index.html` mediante `npm run preview`.

Expected: galería, reels, servicios, casos, skills, contacto y CV funcionan; los tres idiomas cambian; no hay 404; la consola está limpia.

- [ ] **Step 6: Genera el ZIP definitivo**

Run: `npm run studio` → Generar ZIP.

Expected: `publish/portafolio-netlify-*.zip` actualizado; anota tamaño y entradas en el ledger.

- [ ] **Step 7: Checkpoint final**

Run: `npm test`

Expected: todas las pruebas pasan. El proyecto queda listo para que el dueño edite sin el asistente.
