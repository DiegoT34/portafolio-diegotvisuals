# Carrusel flotante infinito — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans`. Pasos con checkbox (`- [ ]`).

**Goal:** Añadir bajo la galería de Trabajo un carrusel infinito de fotos aleatorias de la biblioteca, con cuadros flotantes que desfilan hacia la derecha y ajustes en el estudio.

**Architecture:** Helpers puros en `js/data/float-carousel.js` (config, baraja, duplicado para bucle), módulo de navegador `js/modules/float-carousel.js` que construye el DOM y el marquee CSS, y un bloque en Ajustes que guarda `site.floatCarousel` en `content/site.json`.

**Tech Stack:** Node.js 20.19+, módulos ES, CSS animations, `node:test`, sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-11-18-floating-photo-carousel-design.md`

## Global Constraints

- Sin deploy ni publicación durante pruebas.
- Suite base **158/158**; cada tarea la deja en verde.
- La clave i18n `work.floatLabel` se añade a **los 3** diccionarios con la misma forma.
- `npm run build` debe quedar correcto.
- Respetar `prefers-reduced-motion` y `(hover:none)`.
- El repo es privado en GitHub; los cambios se commitean y pushean al cerrar.

## Review Focus

1. Baraja reproducible con `rng` inyectable → sin duplicados y respetando `slugs`/`source`.
2. Track duplicado → bucle continuo sin salto al reiniciar.
3. Lightbox con índice correcto aunque la lista esté duplicada.
4. `enabled:false` → sin hueco visible y sin animación.
5. Ajustes fuera de rango (speed/count/size) → normalizados, sin romper el sitio.

---

## Task 1: Helpers puros y pruebas

**Files:** `js/data/float-carousel.js`, `tests/float-carousel.test.js`

- [ ] **Step 1: Pruebas que fallan**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  floatDefaults,
  floatConfig,
  selectFloatPhotos,
  duplicateForLoop,
} from '../js/data/float-carousel.js';

const library = {
  images: ['a', 'b', 'c', 'd'].map((slug) => ({
    slug, w: 1200, h: 800, file: `${slug}.jpg`,
    widths: [480, 1000, 1600], formats: ['avif', 'webp'], size: 100, mtimeMs: 1,
  })),
};
const works = [{ slug: 'b', cat: 'retrato' }, { slug: 'd', cat: 'bodas' }];

test('floatConfig aplica defaults y normaliza límites', () => {
  assert.deepEqual(floatConfig({}), floatDefaults());
  const result = floatConfig({
    floatCarousel: { enabled: false, speed: 999, count: 0, size: 5, source: 'otro' },
  });
  assert.equal(result.enabled, false);
  assert.equal(result.speed, 180);
  assert.equal(result.count, 4);
  assert.equal(result.size, 64);
  assert.equal(result.source, 'library');
});

test('selectFloatPhotos baraja con rng inyectable y respeta slugs', () => {
  const config = { ...floatDefaults(), count: 3 };
  const result = selectFloatPhotos({ library, works, config, rng: () => 0.1 });
  assert.equal(result.length, 3);
  assert.equal(new Set(result.map((item) => item.slug)).size, 3);
  const curated = selectFloatPhotos({
    library, works, config: { ...config, slugs: ['b', 'inexistente', 'd'] }, rng: () => 0.5,
  });
  assert.deepEqual(curated.map((item) => item.slug), ['b', 'd']);
  const onlyWorks = selectFloatPhotos({
    library, works, config: { ...config, source: 'works', count: 2 }, rng: () => 0.1,
  });
  assert.deepEqual(onlyWorks.map((item) => item.slug), ['d', 'b']);
});

test('duplicateForLoop devuelve la misma secuencia dos veces', () => {
  const items = [{ slug: 'a' }, { slug: 'b' }];
  assert.deepEqual(duplicateForLoop(items), [...items, ...items]);
});
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `node --test tests/float-carousel.test.js`
Expected: FAIL con módulo no encontrado.

- [ ] **Step 3: Implementar helpers**

`floatDefaults()` devuelve
`{ enabled:true, speed:42, count:12, size:96, source:'library', slugs:[] }`.
`floatConfig(site)` mezcla con defaults y acota `speed` 10–180, `count` 4–30,
`size` 64–160, `source` a `library|works`, `slugs` a array de strings.
`selectFloatPhotos` filtra slugs existentes en `library.images`, elige origen,
baraja Fisher–Yates con `rng` y corta a `count`; cada resultado incluye `slug`,
`w`, `h` y `alt` (el alt se completará en el módulo de navegador desde
`worksAlts`). `duplicateForLoop` devuelve `[...items, ...items]`.

- [ ] **Step 4: Verificar**

`npm test` → suite en verde (159/159).

## Task 2: Markup, i18n y CSS

**Files:** `index.html`, `content/i18n/{es,en,pt}.json`, `css/sections.css`, `css/animations.css`, `css/responsive.css`

- [ ] **Step 1: HTML**

Tras `.work__foot` (cierre en la línea 334 actual) y antes del cierre de
`.container`, añadir:

```html
<div class="float-rail" id="float-rail" data-i18n-attr="aria-label:work.floatLabel" hidden>
  <div class="float-rail__track" id="float-rail-track"></div>
</div>
```

- [ ] **Step 2: i18n**

Añadir `work.floatLabel` a los tres diccionarios con textos naturales:
ES “Galería flotante de fotos”, EN “Floating photo gallery”, PT “Galeria flutuante de fotos”.

- [ ] **Step 3: CSS**

En `css/sections.css`, tras el bloque `.work__count`:

```css
.float-rail { overflow: hidden; margin-top: clamp(2rem, 4vw, 3.4rem); padding: 1.4rem 0; }
.float-rail[hidden] { display: none; }
.float-rail__track { display: flex; align-items: center; gap: 1rem; width: max-content;
  animation: float-right var(--float-speed, 42s) linear infinite; will-change: transform; }
.float-rail:hover .float-rail__track,
.float-rail:focus-within .float-rail__track { animation-play-state: paused; }
.float-card { flex: none; border-radius: var(--radius-lg); overflow: hidden;
  box-shadow: 0 12px 30px rgba(13,13,13,.18);
  animation: float-bob 4s ease-in-out infinite; animation-delay: var(--bob-delay, 0s); }
.float-card img { width: var(--float-size, 96px); height: var(--float-size, 96px);
  object-fit: cover; display: block; }
.float-card__btn { display: block; padding: 0; border: 0; background: none; cursor: zoom-in; }
```

En `css/animations.css`:

```css
@keyframes float-right { to { transform: translate3d(-50%, 0, 0); } }
@keyframes float-bob { 50% { transform: translate3d(0, -8px, 0); } }
@media (prefers-reduced-motion: reduce) {
  .float-rail__track, .float-card { animation: none; }
}
```

En `css/responsive.css`: reducir `--float-size` a 72px en ≤680 y ocultar
`.float-rail` en `@media print`.

- [ ] **Step 4: Verificar**

`npm test` (los diccionarios siguen con la misma forma) y revisar que no haya
clases duplicadas.

## Task 3: Módulo de navegador e init

**Files:** `js/modules/float-carousel.js`, `js/main.js`

- [ ] **Step 1: Módulo**

```js
import libraryData from '../../content/library.json' with { type: 'json' };
import { site } from '../data/site.js';
import { works, getWorkImage } from '../data/works.js';
import { t } from '../i18n/index.js';
import { bindAttr } from '../i18n/index.js';
import { prefersReducedMotion } from './scroll.js';
import {
  floatConfig,
  selectFloatPhotos,
  duplicateForLoop,
} from '../data/float-carousel.js';

export function initFloatCarousel({ lightbox } = {}) {
  const rail = document.getElementById('float-rail');
  const track = document.getElementById('float-rail-track');
  if (!rail || !track) return;
  const config = floatConfig(site);
  if (!config.enabled) return;

  const photos = selectFloatPhotos({ library: libraryData, works, config });
  if (!photos.length) return;
  const items = photos.map((photo) => ({
    slug: photo.slug,
    w: photo.w,
    h: photo.h,
    alt: t(`worksAlts.${photo.slug}`) || photo.slug,
  }));
  const loop = duplicateForLoop(items);
  rail.hidden = false;
  rail.style.setProperty('--float-speed', `${config.speed}s`);
  rail.style.setProperty('--float-size', `${config.size}px`);
  track.innerHTML = loop
    .map(
      (item, index) => `<div class="float-card" style="--bob-delay:${(index % 6) * -0.7}s">
        <button class="float-card__btn" type="button" data-index="${index}" aria-label="${item.alt}">
          <picture>
            <source srcset="${getWorkImage(item.slug, 480, 'avif')}" type="image/avif" />
            <img src="${getWorkImage(item.slug, 480, 'webp')}" alt="${item.alt}" loading="lazy" />
          </picture>
        </button>
      </div>`
    )
    .join('');
  bindAttr(rail);

  track.addEventListener('click', (event) => {
    const button = event.target.closest('[data-index]');
    if (!button) return;
    const index = Number(button.dataset.index) % items.length;
    lightbox?.open({ items, index });
  });

  if (prefersReducedMotion) {
    track.style.animation = 'none';
    rail.querySelectorAll('.float-card').forEach((card) => {
      card.style.animation = 'none';
    });
  }
}
```

Nota: escapar `item.alt` con `textContent` si contiene comillas; el helper
puede construir el botón por DOM en vez de `innerHTML` para evitarlo. El índice
se normaliza con `% items.length` porque la lista está duplicada.

- [ ] **Step 2: Init en `main.js`**

Importar `initFloatCarousel` y llamarlo justo después de
`initWork({ lightbox });`, antes de `initReels()`.

- [ ] **Step 3: Verificar**

`npm test` y `npm run build`.

## Task 4: Ajustes en el estudio

**Files:** `studio/panels/settings.js`

- [ ] **Step 1: Bloque**

Tras `box.append(aiBox);` y antes de `const diag = block('Diagnóstico');`,
añadir `block('Carrusel flotante de fotos')` con:

- checkbox **Activado** → `site.floatCarousel.enabled` (default `true`);
- `input type=number` **Velocidad (s por vuelta)** min 10 max 180 → `speed` (default 42);
- **Fotos visibles** min 4 max 30 → `count` (default 12);
- **Tamaño de los cuadros (px)** min 64 max 160 → `size` (default 96);
- `<select>` **Origen** con `Toda la biblioteca` / `Solo la galería` → `source`;
- botón **Elegir fotos concretas** usando `openPicker({ ctx, mode:'images', multiple:true })`
  que guarda los slugs seleccionados en `slugs`, y botón **Usar todas** que los vacía.

Todos escriben con `ctx.store.update('site', (site) => { site.floatCarousel = { ... }; })`.
Usar los patrones de checkbox en `contact.js` y número en `about.js`.

- [ ] **Step 2: Verificar**

Navegador: cambiar cada ajuste, Guardar, recargar y comprobar que el carrusel
refleja la configuración. Sin publicar.

## Task 5: Cierre

Documentar en `README.md`, `docs/studio.md` y el ledger; `npm test` y
`npm run build`; verificar en navegador los cinco puntos del Review Focus,
console limpia y commit/push al repo.
