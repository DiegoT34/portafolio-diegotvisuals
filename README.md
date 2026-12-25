# DIEGOTVISUALS — Portafolio creativo

Sitio de una página para fotografía, edición de video, filmmaking y diseño
gráfico. HTML + CSS + JavaScript con Vite, GSAP y Lenis.

## Editor local

La forma recomendada de editar el contenido es el estudio local:

```bash
npm run studio
```

El estudio también vive en GitHub: se abre en
<https://diegot34.github.io/portafolio-diegotvisuals/estudio-x7k2/> desde
cualquier navegador (**modo serverless**: lee y escribe contra la API de
GitHub, con un token guardado en el navegador; vídeos con ffmpeg.wasm). Está
privado: la URL oculta es `estudio-x7k2/` y un portón pide contraseña
(`estudio2026`, se cambia en `estudio-x7k2/access.js`). El modo local añade
ffmpeg nativo, `npm test`, ZIP de respaldo y copias `.backups`.

También puedes hacer doble clic en `ABRIR ESTUDIO.bat`: arranca la página
(`http://localhost:5173/`) y el estudio (`http://127.0.0.1:4317/estudio-x7k2/`)
y abre las dos pestañas. `CERRAR ESTUDIO.bat` cierra ambos servidores, la vista
previa compilada y el túnel de Cloudflare. `CLOUDFLARE TEST.bat` abre o cierra
un túnel rápido de Cloudflare para probar el portafolio desde fuera; apúntalo
siempre al 5173, nunca al 4317 (el estudio es privado y de uso local).

El estudio abre en un **Resumen** con métricas y atajos, permite cambiar fotos,
reels, servicios, casos, skills, sobre mí,
contacto, CV, retrato y textos de sección en ES/EN/PT, con vista previa real
(ocultable desde la cabecera), deshacer, copias y papelera. Los selectores de
imágenes abren una ventana flotante con miniaturas y búsqueda, y en Trabajo
puedes añadir fotos desde archivo o desde la biblioteca, crear categorías
nuevas para clasificarlas y reordenarlas arrastrando, con búsqueda, filtros y
vista de tabla. También hay un panel de
traducciones pendientes, buscador global con Ctrl+K, alt y borrado en lote,
reemplazo de fotos y duplicado de servicios/casos. El fondo del hero se
cambia desde **Inicio → Fondo del hero**, subiendo un archivo o eligiendo una
foto de la biblioteca. La cabecera avisa si hay cambios sin publicar, y el
estudio recuerda panel, idioma, filtro y scroll. Las subidas muestran un mini
panel con total, completadas y pendientes, y **Subir** abre un checklist antes
de publicar con historial y restauración de deploys. Guarda un borrador local
- **Historial y respaldo:** el proyecto se publica en GitHub: **Subir** hace
  commit + push y GitHub Actions compila y publica el sitio en GitHub Pages.
- **Subida visible:** el panel muestra las fases reales del deploy.
- **Edición en vivo:** lo que escribes se ve en la vista previa al momento.
- **Carrusel flotante:** bajo la galería de Trabajo, fotos aleatorias de la
  biblioteca desfilan hacia la derecha con vaivén; se ajusta desde
  **Ajustes → Carrusel flotante de fotos**.

Guía completa: [`docs/studio.md`](docs/studio.md).

## Requisitos

- Node.js 20.19 o superior (probado con Node 24)
- ffmpeg y ffprobe: ya vienen incluidos en `tools/` (imágenes, reels y retrato)
- Windows 10 o superior para el ZIP (`tar.exe`) y `ABRIR ESTUDIO.bat`
- `cloudflared` en el PATH solo si vas a usar `CLOUDFLARE TEST.bat`
- Git en el PATH y credenciales de GitHub (`~/.git-credentials` con tu token)
  solo si quieres usar **Subir** (publicación automática)

## Puesta en marcha

```bash
npm install
npm run dev
```

Abre `http://localhost:5173`.

## Contenido

La fuente de verdad vive en `content/`:

| Archivo | Contenido |
| --- | --- |
| `content/site.json` | Nombre, ciudad, correo, WhatsApp, teléfono, Instagram, CV, cifras y versión del retrato |
| `content/works.json` | Orden y categoría de las 89 fotos de la galería |
| `content/library.json` | Imágenes disponibles, dimensiones y variantes |
| `content/reels.json` | Reels, póster y versión |
| `content/services.json` | Servicios, medios y rotación |
| `content/best-works.json` | Los 8 casos de “8 piezas que me fascinan” |
| `content/skills.json` | Herramientas, IA y habilidades blandas |
| `content/i18n/{es,en,pt}.json` | Textos completos en los tres idiomas |

Los módulos de `js/data/` y `js/i18n/` son envoltorios finos: no hace falta
editarlos a mano. El estudio escribe esos JSON.

## Cambiar el CV

1. Abre **CV** en el estudio y sube el PDF de cada idioma.
2. También puedes reemplazar los archivos de `assets/cv/` y actualizar
   `content/site.json` a mano.
3. Los PDFs se suben ya maquetados; el estudio no edita su contenido.

## Agregar fotos

1. Abre **Trabajo** en el estudio y usa “Añadir fotos” o “Desde biblioteca”.
2. Se copian a `FOTOS PARA LA GALERIA DE IMAGENES/`, se generan sus variantes
   AVIF/WebP en `assets/img/works/` y se añaden a la biblioteca y a la galería.
   Las imágenes repetidas (mismo contenido, aunque tengan otro nombre) se
   bloquean indicando cuál ya existe.
3. `npm run optimize` sincroniza la biblioteca si tocas los originales a mano.

Los originales nunca se modifican.

## Videos

- El estudio sube y comprime reels (MP4 vertical, altura máxima 960, sin audio,
  `+faststart`) y genera el póster WebP.
- `npm run videos` sigue disponible para comprimir los dos clips base.
- Los videos se cargan solo al pasar el cursor.

## QR de Instagram

El estudio regenera `assets/img/qr-instagram.svg` con la URL actual desde
**Contacto → Regenerar QR de Instagram** y sube su `?v=` en `index.html` para
que la caché immutable de `/img/*` no sirva el QR viejo. `npm run qr` hace lo
mismo leyendo `content/site.json`.

## Carga de imágenes y caché

- Las tarjetas de la galería muestran un **esqueleto animado** mientras su foto
  no está lista.
- Las fotos se cargan cuando entran en un margen de 900 px alrededor del
  viewport; las que están lejos no se descargan ni se pintan.
- Al entrar a la página se **precargan todas las miniaturas** de la galería en
  segundo plano (3 en paralelo, prioridad baja) para que el scroll sea fluido.
- Un **service worker** (`assets/sw.js`) guarda imágenes y videos en caché con
  estrategia *cache-first*. Los SVG no se cachean para que el QR no se quede
  viejo.
- `assets/_headers` define caché de un año para `/img/*` y `/video/*` en
  hostings compatibles (Netlify, Cloudflare Pages); GitHub Pages lo ignora y
  el service worker ya cubre la caché.

Los reels y el retrato suben su `?v=` al reemplazarse; las fotos nuevas usan un
slug nuevo. No reemplaces una foto conservando el mismo nombre: quita la entrada
y sube el archivo con otro nombre. Si vuelves a subir una foto eliminada con el
mismo nombre, fuerza recarga (Ctrl+F5).

## Estructura

```
index.html
css/            base, layout, secciones, animaciones y responsive
js/main.js      arranque
js/modules/     scroll, hero, galería, lightbox, servicios, casos, skills, about, contacto
js/data/        envoltorios de content/*.json
js/i18n/        envoltorios de content/i18n/*.json y motor de runas
content/        fuente de verdad editable (no se publica)
estudio-x7k2/   panel del estudio (local y serverless, privado)
assets/         carpeta pública: img/, video/, cv/, favicon, sw.js
scripts/        optimización, compresión, QR, CV y servidor del estudio
tools/          ffmpeg.exe, ffprobe.exe y DLLs incluidos (sin instalar ni PATH)
tests/          pruebas de datos, i18n y estudio
docs/           documentación y plantilla del CV
publish/        ZIP de respaldo (no se publica)
```

## Producción

```bash
npm run build
npm run preview
```

El resultado queda en `dist/`. Para publicar usa **Subir** en la cabecera del
estudio: construye el sitio, hace commit + push a
`DiegoT34/portafolio-diegotvisuals` y **GitHub Actions** compila con Vite y
publica en Pages (~2 minutos). El ZIP de respaldo queda en
`publish/portafolio-AAAAMMDD-HHmm.zip` (no incluye `content/`,
`estudio-x7k2/`, `scripts/`, `tests/` ni `docs/`).

También puedes publicar desde la terminal: `git add -A`, `git commit` y
`git push`. Las credenciales de git viven en `~/.git-credentials` de tu PC,
fuera del proyecto.

Más detalles: [`docs/deploy-github.md`](docs/deploy-github.md) y
[`docs/studio.md`](docs/studio.md).

## Notas

- La barra de scroll está oculta, pero el desplazamiento funciona con rueda,
  teclado, touch y enlaces internos.
- El brillo del hero se calcula con gradientes y solo dos sombras de texto para
  no penalizar el rendimiento.
- La luz que revela la fase 2 sigue al cursor solo en equipos con puntero fino.
- Los efectos de desenfoque y las rotaciones automáticas se desactivan en
  pantallas táctiles y con `prefers-reduced-motion`.
- El visor de la galería es un carrusel 3D circular, sin pies de foto.
- El diseño respeta la paleta `#C7D7D9`, `#0D0D0D` y blanco.
