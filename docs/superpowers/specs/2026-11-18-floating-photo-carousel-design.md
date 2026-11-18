# Carrusel flotante infinito de fotografías — Diseño

- **Fecha:** 2026-11-18
- **Estado:** propuesto y aprobado en conversación
- **Ámbito:** web pública (`index.html`, `css/`, `js/`), contenido (`content/site.json`, `content/i18n/`) y estudio (`studio/panels/settings.js`)
- **Nota:** esta petición **cambia deliberadamente el diseño visual de la web**, que estaba fuera de alcance en specs anteriores.

## 1. Objetivo

Añadir, justo debajo de la galería de Trabajo, una franja con un carrusel
infinito de fotografías tomadas al azar de la biblioteca. Los cuadros flotan
ligeramente y desfilan hacia la derecha. Debe poder activarse y ajustarse desde
el estudio sin tocar código.

## 2. Decisiones aprobadas

- **Ubicación:** después de `.work__foot` (nota y contador) y antes del cierre de
  `.container` de `#trabajo`, es decir, bajo la paginación y antes de `#reels`.
- **Aleatoriedad:** se baraja una muestra al cargar la página y esas fotos rotan
  en bucle; no se elige una foto nueva en cada fotograma.
- **Movimiento:** marquee CSS con track duplicado y `translateX(-50%)`, con un
  vaivén vertical suave en cada cuadro. Hacia la derecha.
- **Estudio:** ajustes simples (activar, velocidad, número de fotos, tamaño,
  origen biblioteca/galería y slugs concretos opcionales).
- Sin dependencias nuevas; se reutiliza el lightbox y el selector de imágenes
  existentes.

## 3. Estructura en la web

`index.html` (entre las líneas 334 y 335 actuales):

```html
<div class="float-rail" id="float-rail" aria-label="...">
  <div class="float-rail__track" id="float-rail-track"></div>
</div>
```

La etiqueta accesible se añade con `data-i18n-attr="aria-label:work.floatLabel"`
y la clave `work.floatLabel` a `content/i18n/{es,en,pt}.json` (misma forma en los
tres; los tests de diccionarios lo exigen).

## 4. Datos y selección

Nuevo módulo puro `js/data/float-carousel.js`:

- `floatDefaults()` → `{ enabled: true, speed: 42, count: 12, size: 96, source: 'library', slugs: [] }`.
- `floatConfig(site)` → normaliza `site.floatCarousel` con los defaults;
  `speed` en segundos por ciclo (10–180), `count` 4–30, `size` en px (64–160).
- `selectFloatPhotos({ library, works, config, rng = Math.random })` →
  - si `config.slugs` no está vacío, usa esos slugs que existan en la biblioteca;
  - si `config.source === 'works'`, usa los slugs de `works`;
  - si no, usa todas las imágenes de `library`;
  - baraja con Fisher–Yates usando `rng` inyectable;
  - devuelve hasta `config.count` entradas `{ slug, w, h, alt }`.
- `duplicateForLoop(items)` → `[...items, ...items]` para que el giro sea
  continuo.

El módulo de navegador `js/modules/float-carousel.js`:

- Importa `library` desde `content/library.json`, `works` desde
  `js/data/works.js`, `site` desde `js/data/site.js`, los helpers puros,
  `bindAttr`/`t` y `prefersReducedMotion`.
- Si `!config.enabled` o no hay fotos, no inserta nada y no deja hueco
  (el contenedor queda `hidden`).
- Construye cada cuadro con `<picture>` (AVIF y WebP a 480 px), tamaño desde
  `config.size`, `alt` desde `worksAlts.<slug>` o el slug, y `data-slug`.
- Duplica la lista para el bucle y asigna un retardo de vaivén escalonado por
  índice.
- Al hacer clic, abre el lightbox con la lista elegida y el índice
  correspondiente (el índice se ajusta porque la lista está duplicada).
- Pausa el desplazamiento en `:hover`/`:focus-within`.
- Si `prefersReducedMotion`, muestra los cuadros quietos.
- Se inicializa desde `main.js` justo después de `initWork({ lightbox })`.

## 5. CSS y responsive

- `css/sections.css`: `.float-rail` con `overflow:hidden` y padding vertical;
  `.float-rail__track` con `display:flex`, `width:max-content`,
  `animation: float-right <speed>s linear infinite`, `will-change:transform`;
  `.float-card` con `border-radius`, `box-shadow`, `flex:none`, y una animación
  de vaivén vertical con retardo por índice.
- `css/animations.css`: `@keyframes float-right` de `translateX(0)` a
  `translateX(-50%)`, y `@keyframes float-bob`.
- Suspender ambas animaciones en `prefers-reduced-motion`.
- Ocultar el bloque en `@media print`.
- En pantallas pequeñas reducir alto y separación; en `(hover:none)` no pausar
  porque no hay hover.

## 6. Estudio

En **Ajustes**, bloque “Carrusel flotante de fotos”:

- Checkbox **Activado** → `site.floatCarousel.enabled`.
- Número **Velocidad (s por vuelta)** → `speed`.
- Número **Fotos visibles** → `count`.
- Número **Tamaño de los cuadros (px)** → `size`.
- Select **Origen**: “Toda la biblioteca” / “Solo la galería” → `source`.
- Botón **Elegir fotos concretas** con `openPicker({ mode:'images', multiple:true })`
  → graba slugs en `slugs`; botón **Usar todas** los vacía.
- Todo escribe con `ctx.store.update('site', …)` y se guarda con el flujo normal.
- La vista previa permite verlo al recargar; el editor remoto usa contenido
  guardado, igual que otros ajustes.

## 7. Pruebas y verificación

- `tests/float-carousel.test.js` con `node:test`: defaults, normalización de
  límites, baraja con `rng` fijo, respeto de `slugs`, `source: 'works'`, y
  duplicación para el bucle.
- Comprobar en navegador: aparición bajo la paginación, movimiento hacia la
  derecha, vaivén, clic abre lightbox, pausa al pasar el cursor, reduced motion,
  ajustes del estudio y recarga.
- `npm test` en verde y `npm run build` correcto. Sin deploy ni publicación
  durante las pruebas.

## 8. Criterios de aceptación

- El carrusel aparece bajo la paginación y antes de `#reels`.
- Las fotos salen de la biblioteca y se barajan al cargar.
- Los cuadros flotan y desfilan hacia la derecha de forma infinita.
- Se puede activar/desactivar y ajustar desde el estudio.
- No rompe i18n, accesibilidad, responsive ni la suite de tests.
