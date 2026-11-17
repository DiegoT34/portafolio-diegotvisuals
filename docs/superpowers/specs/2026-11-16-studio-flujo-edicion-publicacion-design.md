# Estudio DIEGOTVISUALS — Flujo diario, edición y publicación

- **Fecha:** 2026-11-16
- **Estado:** spec aprobado por el usuario el 2026-11-16; ampliado el 2026-11-17 con el mini panel de carga de la fase 3; fases 1 y 2 implementadas y verificadas
- **Ámbito:** estudio local (`studio/`, `scripts/studio/`, `content/`)
- **Entrega:** tres fases, cada una usable y probada

## 1. Contexto

El estudio ya permite editar todo el contenido del portafolio, gestionar la
biblioteca, validar, guardar con copias, generar el ZIP y publicar en Netlify
con token. El contenido actual tiene 87 fotos, 5 servicios, 8 casos, 5 reels y
textos en ES/EN/PT.

Lo que falta es quitar fricción del trabajo diario, hacer más segura la edición
y evitar publicar a ciegas. También falta poder cambiar desde el estudio la
imagen del hero que se revela con el cursor (`hero-reveal`).

## 2. Objetivos

1. Editar y publicar con menos pasos y menos riesgo de olvidar algo.
2. Poder cambiar el fondo del hero sin tocar archivos a mano.
3. Hacer accionables las traducciones pendientes y la biblioteca.
4. No degradar el sitio publicado ni el flujo actual de ZIP + Netlify Drop.
5. Mantener el estudio local, sin login ni dependencias externas nuevas.

## 3. Fuera de alcance

- Traducción automática por IA.
- CMS externo, analíticas o modo claro.
- Editor de recorte con punto focal manual.
- Cambios en el diseño visual del sitio publicado.
- Publicaciones reales durante pruebas o implementación.

## 4. Decisiones aprobadas

- **Fondo del hero:** se podrá **subir un archivo** o **elegir una foto de la
  biblioteca**. Se recorta a 3:2 y se generan AVIF/WebP de 1200 y 2000 px.
- **Alt en lote:** texto común con numeración automática (`Sesión de bodas 1`,
  `Sesión de bodas 2`…).
- **Entrega por fases:** fase 1 flujo diario + hero; fase 2 edición y
  biblioteca; fase 3 publicación y checklist.
- **Reemplazo de fotos:** se crea una imagen nueva con slug nuevo y se
  actualizan todas las referencias. No se reemplaza el archivo con el mismo
  nombre, para evitar cachés antiguas y referencias rotas.
- **Mini panel de carga (fase 3):** todas las subidas de medios pasan por una cola
  global con contadores de total, completadas y pendientes. Se implementa
  envolviendo los métodos de subida de `studio/api.js`, sin editar los paneles.

## 5. Fase 1 — Flujo diario y fondo del hero

### 5.1 Fondo del hero

**Experiencia**

En **Inicio**, dentro del bloque del retrato, se añade un bloque nuevo
**“Fondo del hero”**:

- Miniatura del fondo actual (`/img/hero-reveal-1200.webp?v=…`).
- Botón **Subir fondo**: acepta JPG, PNG y WebP.
- Botón **Elegir de biblioteca**: abre el selector flotante en modo imagen y
  selección simple.
- Texto de ayuda: “Se recorta a 3:2 y se genera AVIF/WebP para 1200 y 2000 px.
  Se mantiene el efecto de revelado con el cursor.”

Al terminar, se muestra un toast y la miniatura se actualiza. El cambio de
imagen no requiere guardar el contenido: el servidor ya escribió los archivos y
actualizó `index.html`. El indicador de “cambios sin publicar” se encenderá
porque el HTML cambió.

**Servidor**

Nuevo `saveHeroReveal` en `scripts/studio/media.mjs`:

- Valida tamaño máximo 25 MB y formato JPG/PNG/WebP.
- Escribe el original temporal en `content/.hero-reveal-source.<ext>`.
- Genera en `assets/img/`:
  - `hero-reveal-1200.avif`
  - `hero-reveal-1200.webp`
  - `hero-reveal-2000.avif`
  - `hero-reveal-2000.webp`
- Recorte centrado a 3:2:
  - 1200×800
  - 2000×1333
- Usa ffmpeg con `scale` + `crop` y los mismos códecs que `encodeImage`
  (`libsvtav1` para AVIF, `libwebp` para WebP).
- Actualiza el `?v=` de las cuatro URLs en `index.html` con un timestamp.
- Devuelve `{ version }`.

Nueva `saveHeroRevealFromLibrary({ root, slug, now })`:

- Lee `content/library.json`, busca la imagen y toma su original de
  `FOTOS PARA LA GALERIA DE IMAGENES/<file>`.
- Llama al mismo proceso de generación y actualización del HTML.
- Error 404 si el slug no existe.

**API**

| Ruta | Método | Cuerpo | Respuesta |
| --- | --- | --- | --- |
| `/api/hero-reveal` | GET | — | `{ version }` leído de `index.html` |
| `/api/hero-reveal` | POST | binario + `x-filename` | `{ version }` |
| `/api/hero-reveal/library` | POST | `{ slug }` | `{ version }` |

La versión vive en `index.html`, no en `content/site.json`. Así una imagen no
deja el contenido “sucio” ni compite con el guardado de JSON. El panel consulta
`GET /api/hero-reveal` al montar y usa la versión devuelta por la subida.

**Validación**

- Añadir a `validate.mjs` una comprobación de que existen
  `/img/hero-reveal-1200.webp` y `/img/hero-reveal-2000.webp`. Si faltan, error.
- El recorte 3:2 se hace en servidor; el CSS mantiene
  `object-fit: cover` y `object-position: 50% 54%`.

**Pruebas**

- `tests/studio-hero-reveal.test.js`:
  - `bumpHeroRevealVersion` actualiza las cuatro URLs y no toca otras.
  - `saveHeroReveal` genera los cuatro archivos y devuelve una versión.
  - `saveHeroRevealFromLibrary` rechaza un slug inexistente.
  - La ruta rechaza archivos demasiado grandes y formatos no admitidos.

### 5.2 Vista previa sincronizada y refresco al guardar

**Sincronización**

Mapa de panel a sección del sitio:

| Panel | Sección |
| --- | --- |
| Inicio | `#inicio` |
| Trabajo | `#trabajo` |
| Reels | `#reels` |
| Servicios | `#servicios` |
| Mejores | `#mejores` |
| Skills | `#skills` |
| Sobre mí | `#sobre-mi` |
| Contacto | `#contacto` |
| CV | `#contacto` |
| Biblioteca / Ajustes | sin cambio |

Al abrir un panel, el estudio hace `scrollIntoView({ behavior: 'smooth' })`
sobre la sección del iframe. Si el iframe aún no ha cargado, guarda la sección
pendiente y la aplica en el evento `load`.

No se modifica el sitio publicado: el iframe es del mismo origen y se accede a
su `contentDocument`.

**Refresco al guardar**

Después de un guardado correcto y si la vista previa está visible:

1. Se recarga el iframe.
2. Al terminar `load`, se desplaza a la sección del panel activo.
3. No se pierde el estado de la vista previa (visible/oculta).

También se refresca después de subir retrato, fondo del hero, CV, imagen o
reel, con la sección correspondiente.

### 5.3 Aviso de cambios sin publicar

**Datos**

En el archivo local de Netlify
(`%LOCALAPPDATA%\DiegotVisuals\studio-netlify.json`) se añaden:

```json
{
  "publishedDigest": "sha1…",
  "publishedAt": "2026-11-16T…"
}
```

`contentDigest(root)` calcula SHA-1 de estos archivos, en orden:

- `content/site.json`
- `content/works.json`
- `content/reels.json`
- `content/services.json`
- `content/best-works.json`
- `content/skills.json`
- `content/i18n/es.json`, `en.json`, `pt.json`
- `content/library.json`
- `index.html`
- `css/**/*.css`
- `js/**/*.js`

**Estado**

`getNetlifyStatus()` devuelve además:

- `outdated`: `true` si el digest actual difiere del publicado; `false` si
  coincide; `null` si no hay registro.
- `publishedAt`: fecha de la última subida registrada.
- `lastDeploy`: se mantiene.

Al terminar un deploy del estudio se guardan `publishedDigest` y
`publishedAt`. Si se restaura un deploy antiguo, se borra `publishedDigest`
(la web live ya no coincide con el contenido local) y se actualiza
`lastDeploy`.

**UI**

En la cabecera, junto a **Subir**, se añade un indicador compacto:

- `Publicado` (verde) si `outdated === false`.
- `Cambios sin publicar` (ámbar) si `outdated === true`.
- `Sin registro` (gris) si `outdated === null`.

Al pulsarlo se abre un diálogo con fecha de última subida, estado, subidas
restantes y un botón **Ir a Ajustes**. Se actualiza después de guardar, subir y
restaurar.

### 5.4 Recordar el estado del estudio

Nuevo `studio/ui-state.js`, persistido en `localStorage` con la clave
`dgv-studio-ui-v1`:

```json
{
  "panel": "trabajo",
  "langs": { "trabajo": "en", "servicios": "es" },
  "filters": { "work": "bodas", "libraryOnlyUnused": false },
  "scroll": { "trabajo": 840 }
}
```

- `panel`: se restaura al cargar; si ya no existe, se usa `inicio`.
- `langs`: cada panel lee y escribe su idioma activo. `languageTabs` deja de
  usar una variable local.
- `filters`: Trabajo guarda la categoría activa; Biblioteca guarda “Solo sin
  usar”.
- `scroll`: se guarda con debounce de 150 ms al cambiar de panel y se restaura
  después del montaje.
- Deshacer/Rehacer re-montan el panel, pero conservan idioma, filtro y scroll.
- Si `localStorage` falla o está lleno, se usa un estado en memoria y no se
  bloquea la edición.

### 5.5 Deshacer en el aviso

`toast(message, { actionLabel, onAction, timeout })`:

- El toast actual pasa a admitir un botón de acción.
- Al quitar una foto de Trabajo, un servicio o un caso:
  - El borrado es inmediato, sin diálogo de confirmación.
  - El toast muestra **“Deshacer”**.
  - Al pulsarlo se ejecuta `store.undo()` y se re-monta el panel activo.
- El timeout es de 5 segundos para dar tiempo a reaccionar.
- Varias acciones seguidas sustituyen el toast; el botón deshace el último
  cambio, que es el comportamiento esperado.

## 6. Fase 2 — Edición y biblioteca

### 6.1 Panel de traducciones

Nuevo panel `studio/panels/translations.js`, registrado como **Traducciones**
después de Contacto.

- Pestañas EN/PT.
- Filtro por sección y búsqueda.
- “Solo pendientes” activado por defecto.
- Pendiente = valor vacío o idéntico al español (con la misma excepción de
  cadenas cortas/fijas que usa `validate.mjs`).
- Cada fila muestra:
  - Ruta legible (por ejemplo `hero.rolesText`).
  - Referencia ES.
  - Campo de edición (input o textarea según longitud).
  - Botón **Copiar de ES**.
- Cabecera de sección con progreso `12/18` y botón **Copiar todo de ES**.
- Los cambios actualizan `i18n` en el store y marcan dirty. Se guardan con el
  flujo normal.
- Se excluye `a11y` porque es fijo. `worksAlts` se incluye en una pestaña
  aparte “Fotos” para no mezclar cientos de alts con los textos de sección.
- Utilidad compartida `getAtPath` / `setAtPath` en `studio/state.js`.

### 6.2 Buscador global `Ctrl + K`

Nuevo `studio/command-palette.js`, abierto con `Ctrl+K` / `Cmd+K`:

- Secciones del estudio.
- Fotos de Trabajo (slug + alt ES).
- Servicios (título ES).
- Casos (título ES).
- Acciones: Guardar, Revisar, Generar ZIP, Subir, Abrir página, Ocultar/Mostrar
  vista, Ir a Ajustes.
- Búsqueda sin acentos, insensible a mayúsculas; primero coincidencias al
  inicio.
- Navegación con flechas, Enter para ejecutar, Esc para cerrar.
- Al elegir una foto, servicio o caso, abre el panel y resalta el elemento con
  el bus de foco de 6.6.
- `studio.js` expone `ctx.actions` con Guardar, Revisar, Generar ZIP, Subir,
  Abrir página, Ocultar/Mostrar vista e Ir a Ajustes para que la paleta no
  dependa de clics simulados.

### 6.3 Acciones en lote en Trabajo

La barra de Trabajo añade:

- **Seleccionar todo** (las fotos del filtro activo) y **Limpiar**.
- **Alt en lote**.
- **Quitar seleccionadas**.

**Alt en lote**

Diálogo con:

- Texto base.
- Vista previa de los tres primeros resultados.
- Checkbox **Copiar también a EN/PT** (desactivado por defecto).

Al aplicar:

- Para cada foto seleccionada, en el orden de la galería:
  - `i18n.es.worksAlts[slug] = "<base> <n>"`.
  - Si el checkbox está activo, se copia el mismo texto a EN/PT.
- Un solo `updateMany(['i18n'])` para que Deshacer revierta todo.
- El alt ES no se deja vacío; si la base está vacía, se cancela.

**Quitar seleccionadas**

- Un solo `updateMany(['works', 'i18n'])`.
- Toast con **Deshacer**.

### 6.4 Reemplazar una foto conservando sus usos

Botón **Reemplazar foto** en cada tarjeta de Biblioteca.

Flujo:

1. Se elige un archivo JPG/PNG/WebP.
2. Se sube con `api.uploadImage`, que crea una entrada nueva en la biblioteca.
3. Antes de aplicar, se calculan los usos actuales de la foto vieja:
   galería, servicios y casos.
4. Se muestra una confirmación: “Se reemplazará en 2 servicios y 1 caso. La
   foto anterior quedará en la biblioteca como sin usar.”
5. Se actualiza el store:
   - `works.items[].slug`: viejo → nuevo.
   - `services[].media[].slug`: viejo → nuevo.
   - `bestWorks[].slug`: viejo → nuevo.
   - `i18n[lang].worksAlts`: se mueve la clave vieja a la nueva en ES/EN/PT.
6. Se guarda con el flujo normal.

La foto anterior **no se borra**; queda en la biblioteca y el panel la marca
como “sin usar”. El usuario puede eliminarla desde Biblioteca. No se toca el
código del sitio ni se reemplazan archivos con el mismo nombre, así que no hay
problemas de caché.

### 6.5 Duplicar servicio o caso

- Botón **Duplicar** en cada editor de Servicios y Mejores.
- Servicio:
  - Nuevo id único `<id>-copia`, `<id>-copia-2`, etc.
  - Se clona el servicio con sus medios en el mismo orden.
  - Se clonan los textos de `i18n[lang].services.items[id]` para ES/EN/PT.
  - Se añade ` (copia)` al título ES.
  - Se inserta justo después del original.
- Caso:
  - Igual, con `bestWorks` y `i18n[lang].best.items[id]`.
- Un solo `updateMany` para que Deshacer revierta la duplicación.

### 6.6 Usos clicables en Biblioteca y bus de foco

La tarjeta de Biblioteca muestra los usos como botones:

- `Galería`
- `Servicio · <título ES>`
- `Caso · <título ES>`

Al pulsar:

1. `requestFocus(panel, { type, id })` guarda el destino.
2. `openPanel(panel)`.
3. El panel consume el foco y:
   - Trabajo: vuelve al filtro “Todo”, busca la tarjeta y la resalta.
   - Servicios: abre el `<details>` del servicio y resalta el editor.
   - Mejores: abre el `<details>` del caso y lo resalta.
4. El resaltado usa `.is-focused` con un borde de acento durante 2,5 s.

Nuevo `studio/focus.js` con `requestFocus`, `consumeFocus` y `clearFocus`.
El mismo bus lo usa `Ctrl+K`.

### 6.7 Copiar de ES en tags

`chipsField` acepta `reference` (array ES) y `onCopy`:

- Muestra los tags ES debajo de los actuales.
- Botón **Copiar de ES** que reemplaza el array actual.
- Se usa en Servicios, Mejores y en los roles de la marquesina de Inicio.
- Se mantiene el estilo de chips y el orden.

## 7. Fase 3 — Publicación y seguridad

### 7.1 Historial de subidas

En **Ajustes → Publicación automática (Netlify)** se añade un bloque
**Historial de subidas**:

- Botón **Cargar historial** para no llamar a la API en cada render.
- Tabla con las últimas 10 subidas:
  - Fecha.
  - Estado (`ready`, `error`, `processing`).
  - Entorno (`production` u otro).
  - Enlace al deploy.
  - Acción **Restaurar** en las que estén listas.
- Restaurar:
  - Confirmación: “Esto publicará una versión anterior y puede consumir
    crédito. ¿Continuar?”
  - `POST /sites/{site_id}/deploys/{deploy_id}/restore`.
  - Se espera a que el deploy quede `ready` si la API devuelve un id.
  - Se actualiza `lastDeploy`, se borra `publishedDigest` y se refresca el
    estado.
  - Si falla, se muestra el error de Netlify sin cambiar el estado local.

**API**

| Ruta | Método | Cuerpo | Respuesta |
| --- | --- | --- | --- |
| `/api/netlify/deploys` | GET | — | `{ deploys: [...] }` |
| `/api/netlify/restore` | POST | `{ deployId }` | `{ deploy, status }` |

Se usa `GET /sites/{site_id}/deploys?per_page=10` para listar. La respuesta al
navegador solo incluye id, estado, fecha, entorno y URLs; nunca el token.

### 7.2 Checklist antes de publicar

Al pulsar **Subir**:

1. Se pide `POST /api/preflight`.
2. El cliente añade:
   - Cambios sin guardar.
   - Token configurado y subidas restantes.
3. Se abre el diálogo **Antes de publicar** con dos grupos:

**Bloqueantes**

- Cambios sin guardar.
- Errores de validación (incluye referencias rotas o archivos faltantes).
- Token ausente.
- Sin subidas restantes.

**Avisos**

- Traducciones pendientes en EN/PT (número).
- Fotos sin alt ES (número).
- Originales que superan 8 MB (número).
- Textos idénticos al español que no sean de la lista fija.
- Última subida y créditos restantes.

Botones:

- **Cancelar**.
- **Publicar ahora**: deshabilitado si hay bloqueantes; si solo hay avisos, se
  permite publicar y el botón dice **Publicar con avisos**.

El diálogo sustituye a la confirmación simple actual. La publicación sigue
usando `deployToNetlify` y el ZIP de respaldo. No se ejecuta `npm test` dentro
del preflight para no alargarlo; la validación y los avisos son suficientes.

**Servidor**

Nuevo `scripts/studio/preflight.mjs`:

```js
buildPreflight({ content, library, status, dirtyKeys })
```

Devuelve `{ blocking: Check[], warnings: Check[], info: Check[] }`, donde cada
check tiene `{ id, label, detail, count }`. Es una función pura y testeable.
La ruta `POST /api/preflight` lee contenido y biblioteca y devuelve el
resultado; el cliente fusiona los checks de estado de Netlify y dirty.

### 7.3 Mini panel de carga

**Experiencia**

Un panel compacto flotante abajo a la derecha del estudio aparece en cuanto se
inicia una subida y se oculta automáticamente 2,5 s después de que la cola
quede vacía. Muestra:

- **Total**: cuántos archivos se van a subir.
- **Completadas**: cuántos ya se subieron.
- **Pendientes**: cuántos siguen en cola o subiendo.
- Una barra de progreso `completadas/total`.
- Los últimos ítems con su etiqueta (nombre de archivo o descripción) y estado:
  en cola, subiendo, hecho o error.

Si alguna subida falla, el ítem se marca con error, la cola sigue con los
demás y el panel permanece visible hasta que el usuario inicie otra acción o
cierre el estudio. No hay botones de cancelar ni reintentar en esta versión.

**Datos y flujo**

Nuevo `studio/upload-queue.js`, con estado en memoria y fuera de `#panel` para
que sobreviva al cambio de panel y a Deshacer:

```js
enqueue({ label, type, run }) -> Promise
getSnapshot() -> { items, total, completed, pending, failed, active }
subscribe(listener) -> unsubscribe
```

- `run` es la función que hace la subida real y devuelve la respuesta de la
  API. `enqueue` añade el ítem en estado `queued`, lo pasa a `uploading` cuando
  le toca, y a `done` o `error` al terminar. Devuelve la misma promesa al
  llamador, de modo que los paneles siguen recibiendo `{ entry }` como hoy.
- La cola procesa **un ítem a la vez**, en orden de llegada. Un error no
  detiene a los siguientes.
- `subscribe` notifica cada cambio; el panel flotante se suscribe una sola vez
  al arrancar el estudio.

**Integración**

No se modifica ningún panel. En `studio/api.js`, los métodos `uploadImage`,
`uploadVideo`, `uploadPortrait`, `uploadCv` y `uploadHeroReveal` delegan en
`enqueue` con una etiqueta derivada del archivo y un `type` (`foto`, `video`,
`retrato`, `cv`, `hero`). El resto de métodos de `api` no se tocan.

`studio/studio.js` llama una vez a `mountUploadPanel()` al arrancar. El markup
del panel se crea por JS; no hace falta añadir un contenedor al HTML del
estudio, aunque sí se puede añadir un `<div id="upload-panel">` vacío para
claridad. El CSS va en `studio/studio.css` y sube el `?v=` de la hoja.

**Pruebas**

- `tests/studio-upload-queue.test.js`: contadores y estados, orden secuencial,
  un error no bloquea los siguientes, `subscribe` notifica y `getSnapshot` no
  expone mutaciones internas.
- Manual: subir tres fotos a la vez desde Trabajo y comprobar total/completadas
  /pendientes; subir un reel; forzar un error con una extensión no admitida y
  comprobar que la cola sigue y el panel queda visible.

## 8. Arquitectura y archivos

### Nuevos

- `studio/ui-state.js`
- `studio/focus.js`
- `studio/command-palette.js`
- `studio/panels/translations.js`
- `studio/upload-queue.js`
- `scripts/studio/preflight.mjs`
- `tests/studio-hero-reveal.test.js`
- `tests/studio-preflight.test.js`
- `tests/studio-ops-extra.test.js`
- `tests/studio-ui-state.test.js`
- `tests/studio-command-palette.test.js`
- `tests/studio-netlify-history.test.js`
- `tests/studio-upload-queue.test.js`

### Modificados

- `studio/studio.js`: preview, toast con acción, estado, atajo Ctrl+K, preflight.
- `studio/index.html`: bloque de hero, indicador de publicación, versión del CSS.
- `studio/studio.css`: hero, indicador, paleta de comandos, traducciones, foco.
- `studio/api.js`: rutas nuevas y cola de subidas.
- `studio/fields.js`: `chipsField` con referencia/copia.
- `studio/ops.js`: duplicar, reemplazar referencias, alts en lote.
- `studio/panels/home.js`: fondo del hero.
- `studio/panels/work.js`: lote, foco, estado.
- `studio/panels/services.js`: duplicar, tags, foco, estado.
- `studio/panels/best.js`: duplicar, tags, foco, estado.
- `studio/panels/library.js`: usos clicables, reemplazar foto, filtro persistido.
- `studio/panels/settings.js`: historial, estado de publicación.
- `studio/panels/index.js`: panel de traducciones.
- `scripts/studio/media.mjs`: hero reveal.
- `scripts/studio/ffmpeg.mjs`: recorte 3:2 del hero.
- `scripts/studio/server.mjs`: rutas nuevas.
- `scripts/studio/netlify.mjs`: digest, historial, restore.
- `scripts/studio/validate.mjs`: archivos del hero.
- `js/` del sitio: **sin cambios**. El hero se versiona desde el HTML.
- `README.md`, `docs/studio.md`, `docs/deploy-netlify.md`, ledger.

### Datos

- No cambia la estructura de `works.json`, `library.json`, `services.json` ni
  `best-works.json` para el reemplazo: se usa un slug nuevo.
- El historial y el digest viven en el archivo local de Netlify, fuera del
  proyecto.
- El fondo del hero vive en `assets/img/hero-reveal-*` y su versión en
  `index.html`.

## 9. Manejo de errores

- **Hero:** formato no admitido, archivo > 25 MB, ffmpeg falla, slug de
  biblioteca inexistente. Se devuelve un error claro y no se toca el HTML.
- **Iframe:** si no ha cargado, se guarda la sección pendiente; si el acceso al
  documento falla, no se rompe el estudio.
- **localStorage:** si falla, se usa memoria; nunca bloquea guardar.
- **Reemplazo:** si el guardado falla, el store conserva el cambio y se puede
  deshacer; la imagen nueva queda en la biblioteca.
- **Netlify:** token inválido, sin créditos, error de restore. Se muestra el
  mensaje y no se actualiza el estado local como si hubiera funcionado.
- **Conflictos de contenido:** se mantiene el flujo actual de hashes y
  confirmación de sobrescritura.

## 10. Pruebas

La suite actual es **71/71**. Cada fase debe mantenerla en verde y añadir sus
propias pruebas. Los tests que cuentan paneles o secciones se actualizan para
incluir **Traducciones**. Cada fase sube el `?v=` del enlace CSS del estudio
para evitar que una pestaña abierta siga usando la hoja anterior.

- Unitarias:
  - Hero: versión, archivos, recorte, rechazos.
  - Ops: reemplazo de referencias, duplicar, alts en lote.
  - Preflight: bloqueantes/avisos con fixtures.
  - UI state: carga, guardado, fallback.
  - Command palette: búsqueda y ranking.
  - Cola de subidas: contadores, orden secuencial y errores aislados.
  - Netlify: historial, restore, digest, outdated.
- Integración:
  - Rutas nuevas del servidor con `fetch` simulado.
  - Guardado de contenido con hashes.
- Manuales por fase:
  - Subir hero y elegir de biblioteca.
  - Abrir cada panel y comprobar el salto de la preview.
  - Guardar y ver la preview refrescada.
  - Recargar y comprobar panel/idioma/filtro/scroll.
  - Deshacer desde el toast.
  - Traducciones, Ctrl+K, lote, reemplazo, duplicar, usos.
  - Mini panel de carga con varias fotos, un reel y una subida fallida.
   - Historial y checklist sin publicar de verdad.
- No se ejecuta ningún deploy real ni se consumen créditos.

## 11. Criterios de aceptación

### Fase 1

- Subir un JPG/PNG/WebP y elegir una foto de biblioteca generan las cuatro
  variantes y actualizan la versión del HTML.
- La preview salta a la sección del panel y se refresca al guardar.
- La cabecera distingue `Publicado`, `Cambios sin publicar` y `Sin registro`.
- Al recargar se restauran panel, idioma, filtro y scroll.
- Quitar foto/servicio/caso muestra un toast con Deshacer que restaura.
- Tests nuevos y suite existente pasan.

### Fase 2

- El panel de traducciones lista pendientes, filtra y permite copiar por campo
  y por sección.
- Ctrl+K abre, busca y navega con teclado.
- El lote aplica categoría, alt numerado y borrado con Deshacer.
- Reemplazar una foto actualiza galería, servicios, casos y alts, y deja la
  anterior sin usar.
- Duplicar servicio/caso crea una copia editable.
- Los usos de Biblioteca abren y resaltan el destino.
- Los tags se pueden copiar de ES.
- Tests nuevos y suite pasan.

### Fase 3

- El historial lista subidas y restaurar pide confirmación con aviso de
  crédito.
- El checklist bloquea sin token, sin créditos, con cambios sin guardar o con
  errores; avisa de traducciones, alts e imágenes pesadas.
- Publicar desde el checklist usa el flujo actual y actualiza el estado.
- El mini panel cuenta total, completadas y pendientes de todas las subidas,
  aparece y se oculta solo, y un error no bloquea la cola.
- Tests con Netlify simulado pasan.

## 12. Riesgos y mitigación

| Riesgo | Mitigación |
| --- | --- |
| El recorte 3:2 del hero corta al sujeto | Vista previa antes/después y posibilidad de volver a subir; se mantiene `object-position` actual. |
| El reemplazo deja una imagen vieja sin usar | Aviso explícito y filtro “Solo sin usar” en Biblioteca. |
| El panel de traducciones es muy grande | Filtro por sección, “solo pendientes” y pestaña separada para alts. |
| Restaurar un deploy consume crédito | Confirmación con aviso y registro en el historial. |
| localStorage con estado viejo | Clave versionada `v1`, validación de panel y límites de scroll. |
| El preflight se vuelve lento | Solo validación y comprobaciones locales; no ejecuta tests ni builds. |
| Cambios en el HTML del hero chocan con el guardado | El hero no forma parte del contenido JSON; se versiona en HTML y se detecta por el digest. |

## 13. Documentación

Al cerrar cada fase:

- Actualizar `README.md` y `docs/studio.md`.
- Actualizar `docs/deploy-netlify.md` con historial y checklist.
- Añadir la entrada correspondiente al ledger
  `docs/superpowers/plans/2026-11-15-studio-contenido-local-ledger.md`.
- Mantener el ZIP y el contenido actuales sin cambios hasta que el usuario
  decida publicar.
