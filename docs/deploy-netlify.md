# Publicar en Netlify

El sitio es estático: se construye con Vite y el resultado queda en `dist/`.
Esa carpeta es lo único que hay que publicar.

## Opción A — ZIP + Netlify Drop (la más rápida)

1. En el estudio, pulsa **Revisar** y corrige los errores (los avisos no bloquean).
2. Pulsa **Generar ZIP**. Se crea
   `publish/portafolio-netlify-AAAAMMDD-HHmm.zip`.
3. Entra a <https://app.netlify.com/drop> y arrastra el ZIP (o la carpeta
   `dist/`).
4. Netlify te da una URL tipo `https://nombre-random.netlify.app`.
5. En **Site configuration → Change site name** puedes dejarla como
   `diegotvisuals.netlify.app`.
6. Activa HTTPS automático (Netlify ya lo emite).

## Subida automática desde el estudio (API)

La segunda vía sigue usando el ZIP local, pero lo sube a Netlify sin arrastrarlo.

1. En Netlify crea un **Personal Access Token**:
   <https://app.netlify.com/user/applications#personal-access-tokens>.
2. En el estudio abre **Ajustes → Publicación automática (Netlify)**, pega el
   token y deja el sitio `diegotvisuals-portafolio.netlify.app`.
3. Pulsa **Guardar token y vincular**. El estudio obtiene el Site ID y vincula el
   sitio automáticamente.
4. En la cabecera, **Subir** muestra las subidas estimadas restantes del mes
   (`16/20`). Al pulsarlo se abre **Antes de publicar** con bloqueantes y avisos;
   si solo hay avisos, el botón dice **Publicar con avisos**.
5. El token se guarda en tu PC, fuera del proyecto
   (`%LOCALAPPDATA%\DiegotVisuals\studio-netlify.json`), y no se publica.

El plan Free de Netlify usa 300 créditos/mes; cada deploy de producción cuesta
15 (≈20 deploys) y el ancho de banda también consume créditos. El contador es
una estimación. Si quieres cero configuración o se acaban los créditos, usa
**Generar ZIP** y Netlify Drop.

## Historial y restauración

En **Ajustes → Publicación automática (Netlify)**, pulsa **Cargar historial**
para ver las últimas 10 subidas con fecha, estado, entorno y enlace. Solo al
pulsar ese botón se consulta la API de Netlify.

En las subidas listas aparece **Restaurar**: publica esa versión anterior y
pide confirmación porque **puede consumir crédito**. Después de restaurar se
borra el registro de “publicado”, así que la cabecera vuelve a mostrar **Sin
registro** hasta la siguiente subida desde el estudio.

## Antes de publicar

**Subir** ya no pide una confirmación simple: abre un diálogo con tres grupos:

- **Bloqueantes** (impiden publicar): cambios sin guardar, errores de
  validación, token ausente o sin subidas restantes.
- **Avisos** (permiten publicar): traducciones pendientes, fotos sin alt ES,
  originales de más de 8 MB y textos idénticos al español.
- **Información**: créditos restantes y última subida registrada.

Con bloqueantes, el botón de publicación no aparece. Solo con avisos se llama
**Publicar con avisos**; sin avisos, **Publicar ahora**. Cancelar no publica
ni cambia el estado.

> No apuntes el túnel de Cloudflare al 4317: el estudio no tiene login.

## Opción B — GitHub + Netlify (a futuro)

1. Sube el proyecto a un repositorio (sin `node_modules`, `dist`, `publish` ni
   las fotos originales).
2. En Netlify: **Add new site → Import an existing project**.
3. Build command: `npm run build`.
4. Publish directory: `dist`.
5. Netlify lee `netlify.toml`, instala dependencias y reconstruye en cada push.

El contenido vive en `content/` y se compila dentro del bundle; no se publica
como carpeta. `studio/` no forma parte de `dist/`.

## Qué se publica (contenido de `dist/`)

| Archivo / carpeta | Para qué sirve |
| --- | --- |
| `index.html` | Página completa |
| `assets/` | CSS y JS ya empaquetados por Vite |
| `img/` | Fotos, retratos, servicios, QR y portada social |
| `video/` | Reels comprimidos y pósters |
| `cv/CV-DIEGOTVISUALS.pdf` | CV en español |
| `cv/CV-DIEGOTVISUALS-EN.pdf` | CV en inglés |
| `cv/CV-DIEGOTVISUALS-PT.pdf` | CV en portugués |
| `sw.js` | Caché de imágenes y videos |
| `favicon.svg` | Icono de la pestaña |
| `_headers` | Seguridad y caché (Netlify lo lee automáticamente) |

Peso de referencia tras el estudio: **≈72 MB / 582 archivos (588 entradas en el ZIP)**. Puede variar
si añades fotos, reels o cambias el retrato.

## Qué NO se sube

- `content/`: JSON editable, copias y papelera.
- `studio/`: panel local.
- `scripts/` y `tests/`: herramientas y pruebas.
- `docs/`: documentación interna y plantilla del CV.
- `publish/`: los ZIP de publicación.
- `FOTOS PARA LA GALERIA DE IMAGENES/`: originales de trabajo.
- `node_modules/`: Netlify instala lo que necesita al construir.
- `package.json`, `package-lock.json`, `vite.config.js`, `netlify.toml`:
  solo hacen falta si Netlify construye desde GitHub.
- `.gitignore`, `README.md`: no forman parte del sitio.

## Revisión después de publicar

- Portada y retrato cargan bien en escritorio y móvil.
- Filtros de la galería: 10 fotos por página y flechas laterales.
- Reels: se reproducen solos y el botón de play abre el video.
- Botón **Descargar CV** entrega el PDF correcto en cada idioma.
- Selector de idioma: ES, EN y PT cambian toda la página y el CV.
- `?lang=en` y `?lang=pt` abren el idioma correcto; el español no lleva parámetro.
- La elección se conserva al recargar (localStorage `dgv-lang`).
- Los textos visibles hacen la transición de runas; con movimiento reducido cambian al instante.
- Galería y reels conservan su estado al cambiar de idioma.
- Enlaces de WhatsApp, correo e Instagram; el QR de Instagram abre el perfil.
- Consola del navegador sin errores.

## Pruebas remotas con Cloudflare (opcional)

Para enseñar el portafolio desde fuera sin publicar:

1. Ejecuta `CLOUDFLARE TEST.bat` y elige **1. Abrir túnel**.
2. La URL `https://...trycloudflare.com` aparece en la ventana
   “Cloudflare Portafolio”.
3. Compártela; el túnel apunta a `http://localhost:5173` (la página en
   desarrollo), no al estudio.
4. Para cerrarlo, elige **2. Cerrar túnel** o usa `CERRAR ESTUDIO.bat`.

El túnel rápido no tiene garantía de uptime y es solo para pruebas. La
publicación real sigue siendo el ZIP + Netlify Drop. No apuntes el túnel al
4317: el estudio no tiene login.

## Actualizar contenido más adelante

1. Abre el estudio, edita y guarda.
2. Pulsa **Revisar**.
3. Pulsa **Generar ZIP** y súbelo a Netlify Drop.

Los reels y el retrato suben su `?v=` al reemplazarse; las fotos nuevas usan un
slug nuevo. No reemplaces una foto conservando el mismo nombre: quita la entrada
y sube el archivo con otro nombre. Si vuelves a subir una foto eliminada con el
mismo nombre, fuerza recarga (Ctrl+F5). El service worker ya no cachea SVG, así
que el QR regenerado se ve al instante.

Si cambias el diseño o el JS, sube de nuevo `dist/`; el HTML y el JS no se
cachean de forma agresiva.
