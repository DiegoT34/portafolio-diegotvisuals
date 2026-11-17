# Portafolio creativo — Diseño v1

Fecha: 2026-11-13
Estado: aprobado para implementación

## Objetivo

Sitio de una página para un profesional de fotografía, edición de video,
filmmaking y diseño gráfico. Debe sentirse editorial, sobrio y premium, con
movimiento controlado (sin neones) y funcionamiento perfecto en móvil.

## Audiencia y éxito

- Clientes potenciales (bodas, marcas, eventos, producto) que evalúan calidad
  visual y rapidez de contacto.
- Éxito = el visitante entiende en 5 segundos qué hace, ve trabajo real y puede
  contactar o descargar el CV en menos de 2 clics.

## Identidad

- `--base`: `#C7D7D9` (fondo principal)
- `--ink`: `#0D0D0D` (texto y bloques oscuros)
- `--white`: `#FFFFFF` (hero glow, micro-detalles)
- Superficies oscuras alternas para ritmo visual.
- Tipografía: Instrument Serif (display) + Inter (texto/UI).
- Sin barra de scroll visible; sin glow neón; un solo glow blanco difuso en el hero.

## Estructura

1. Header fijo con monograma, navegación y CTA "Hablemos". Menú overlay en móvil.
2. Hero oscuro: "MI PORTAFOLIO" detrás con glow blanco, retrato recortado al centro.
   Ambos se desvanecen y reducen con el scroll (scrub).
3. Marquee de disciplinas.
4. Mi trabajo: filtros por género + masonry de 4/3/2 columnas balanceadas por
   altura. Reveal con `blur → 0`, desplazamiento y asentamiento. Scroll-linked
   defocus/expansión en desktop. Lightbox con teclado y gestos.
5. Servicios: lista numerada con preview de imagen que sigue al cursor (desktop).
6. Mejores trabajos ("8 piezas que me fascinan"): 8 casos con fotografías
   horizontales, apilados con `sticky` en desktop y en formato imagen + texto
   en móvil.
7. Skills: 7 herramientas con medidor animado + habilidades blandas.
8. Sobre mí: retrato, relato, estadísticas animadas, Valencia, Venezuela.
9. Contacto: email CTA, Instagram, WhatsApp, celular, Gmail, descarga de CV.
10. Footer: año, volver arriba.

## Decisiones de implementación

- Hero sobre `#0D0D0D` para que el glow blanco y el recorte del retrato
  funcionen; el resto del sitio vive en `#C7D7D9`.
- Glow del hero sin `filter: blur()`: halo con gradientes radiales y solo dos
  capas de `text-shadow`; el scroll anima únicamente transform y opacity.
- El estado del hero se calcula en cada frame desde `window.scrollY`, de modo
  que siempre se restaura al volver arriba.
- La foto "MI FOTO FASE 2" se superpone al retrato con una máscara radial que
  sigue al cursor (efecto linterna), solo con puntero fino.
- En móvil y tablet el hero reduce el retrato y superpone la parte inferior del
  título con la cabeza, manteniendo la lectura de "MI PORTAFOLIO".
- `assets/` es la carpeta pública de Vite (`publicDir`), por lo que las imágenes
  se sirven como `/img/...`, los videos como `/video/...` y el CV como `/cv/...`.
- Cada foto se sirve en AVIF (CRF 26) con respaldo WebP mediante `<picture>`.
- La vista previa de servicios vive en una columna sticky propia; rota diseños
  cada 1,5 s y reels cada 3–5 s, con videos muteados y precarga diferida.
- El visor de la galería es un carrusel circular 3D de cinco posiciones, sin
  pies de foto.
- La retícula masonry reparte las tarjetas en la columna más corta y se
  reacomoda al cambiar de breakpoint.
- El QR de Instagram se genera como SVG transparente y se apoya en una tarjeta
  del color base para conservar el contraste.
- Datos reales de contacto en `js/data/site.js`.
- El CV de ejemplo se genera con `scripts/make-cv-placeholder.mjs`.

## Movimiento

- Lenis para scroll suave; GSAP ScrollTrigger para reveals.
- Tres variantes de reveal asignadas de forma estable por sección.
- Efectos costosos desactivados en móvil y con `prefers-reduced-motion`.

## Contenido y datos

- Todo el copy editable en `js/data/*.js` (sitio, trabajos, servicios, casos).
- Datos personales como placeholders explícitos: nombre, ciudad, redes, teléfono.
- CV: PDF placeholder en `assets/cv/`.

## Rendimiento

- Fotos originales conservadas intactas en su carpeta.
- Derivados WebP en tres anchos con `srcset`, lazy-load y dimensiones explícitas.
- Objetivo de carga inicial < 2.5 MB.

## Estructura de archivos

```
index.html
package.json / vite.config.js
css/base.css, layout.css, sections.css, animations.css, responsive.css
js/main.js + js/modules/* + js/data/*
assets/  (publicDir de Vite: img/, cv/, favicon.svg)
scripts/optimize-images.mjs, make-cv-placeholder.mjs
docs/superpowers/specs/
```

## Verificación

- Build de Vite sin errores ni warnings de consola.
- Capturas Playwright en 1440×900, 390×844 y 320×760.
- Navegación, filtros, lightbox, enlaces y descarga de CV funcionando.
- Sin scroll horizontal en móvil.
- `prefers-reduced-motion`: todo el contenido visible y sin animaciones.

