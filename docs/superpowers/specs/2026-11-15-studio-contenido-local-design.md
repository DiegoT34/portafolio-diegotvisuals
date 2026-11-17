# Estudio local de contenido — Diseño

- Fecha: 2026-11-15
- Proyecto: DIEGOTVISUALS — portafolio one-page (Vite, HTML/CSS/JS vanilla)
- Estado: aprobado en conversación; pendiente de revisión del spec escrito

## 1. Objetivo

Dar al dueño del portafolio un **estudio de contenido local** para editar casi toda la página sin depender de un asistente: fotos (añadir, reordenar, cambiar de categoría, quitar), reels (subir, reemplazar, ordenar, borrar), servicios, casos, skills, sobre mí, contacto, CV y los textos de sección en ES/EN/PT. El estudio debe ser de bajo mantenimiento: sin cuentas, sin backend en producción y sin cambiar el flujo de publicación actual (ZIP + Netlify Drop).

### Éxito

- Abrir el estudio con doble clic (o `npm run studio`) y editar con vista previa real del sitio al lado.
- Añadir una foto y verla en la galería sin tocar código ni ejecutar comandos a mano.
- Subir un reel y que se comprima, genere póster y aparezca en el carrusel.
- Editar cualquier texto visible de las secciones en los tres idiomas, con aviso de traducciones pendientes.
- Cambiar contacto, redes, CV y retrato del hero.
- Guardar sin miedo: copia previa automática, papelera recuperable y validación antes de escribir.
- Generar un ZIP listo para Netlify y verificarlo antes de subirlo.
- El sitio publicado se ve y se comporta exactamente igual que hoy.

### Fuera de alcance

- Edición online desde el móvil u otro equipo. El estudio solo corre en el PC del dueño.
- Editar el diseño, el orden de las secciones, el CSS o el HTML estructural.
- Crear tipos de sección nuevos o cambiar el layout.
- Editar el contenido interno de los PDFs del CV: se suben ya maquetados.
- Recortar o montar video dentro del estudio: solo se normaliza y comprime.
- Autoguardado en la nube, multiusuario, historial Git o control de versiones distribuido.
- Publicación directa con token de Netlify. La salida sigue siendo un ZIP.
- Traducción automática. El estudio avisa de lo que falta y permite copiar de ES.

## 2. Experiencia del estudio

### 2.1 Acceso

- `npm run studio` inicia Vite en modo middleware y una API local en el mismo puerto (`http://127.0.0.1:4317` por defecto).
- Si el puerto está ocupado, prueba 4318 y 4319; si todos están ocupados, muestra un error claro.
- Abre el navegador en `/studio/` automáticamente.
- Se añade `ABRIR ESTUDIO.bat` en la raíz para abrirlo con doble clic en Windows.
- El estudio **no forma parte del build**: `studio/` no se copia a `dist/` ni se sirve en producción.
- La API solo existe mientras corre `npm run studio`; `npm run dev` y `npm run build` no la exponen.

### 2.2 Layout

- Cabecera fija: nombre del proyecto, estado de guardado (limpio / cambios sin guardar), botones **Deshacer**, **Rehacer**, **Guardar** (Ctrl+S), **Revisar** y **Generar ZIP**.
- Barra lateral: Inicio, Trabajo, Reels, Servicios, Mejores, Skills, Sobre mí, Contacto, CV, Biblioteca, Ajustes.
- Panel central con el formulario de la sección activa.
- Panel derecho con un iframe del sitio real (`/`), recargable y ocultable. En pantallas estrechas, la vista previa pasa a un panel superpuesto que se puede ocultar.
- Indicador de cambios por sección en la barra lateral.
- Tema oscuro coherente con el sitio, tipografía del proyecto y densidad de herramienta (no una réplica del portafolio).

### 2.3 Edición de textos

- Cada sección muestra sus textos con pestañas **ES / EN / PT**.
- Los campos con `<br /><em>` se editan como dos entradas: “Línea 1” y “Línea 2 (énfasis)”. El estudio compone el HTML seguro `<br /><em>…</em>`.
- Las listas (tags, roles de marquesina, soft skills) se editan como chips con añadir, quitar y reordenar.
- Cada campo indica su estado: traducido, idéntico al español o vacío.
- Botón **Copiar de ES** por campo y por sección.
- Los campos con placeholders (`{count}`, `{shown}`, `{title}`) validan que el placeholder siga presente.
- Los metadatos SEO viven en Inicio → “SEO y metadatos”, con aviso si el título supera 60 caracteres o la descripción 160 (no bloquea).
- Los textos de accesibilidad (`a11y.*`), los mensajes del sistema, los nombres de idioma, los contadores plurales y las plantillas de aria quedan fijos. El registro de secciones del estudio define qué es editable.

### 2.4 Trabajo (galería)

- Cuadrícula de miniaturas con carga diferida, filtro por categoría y buscador por slug/alt.
- Reordenar con arrastre y con teclado (Alt + flechas). Selección múltiple con Shift/Ctrl.
- Acciones: cambiar categoría (individual o en lote), editar alt por idioma, abrir imagen en grande, quitar de la galería.
- **Añadir fotos**: selector o arrastre de varios archivos JPG/JPEG/PNG/WebP. Flujo:
  1. Se copian a `FOTOS PARA LA GALERIA DE IMAGENES` con un nombre seguro y único.
  2. Se generan las variantes que falten (480/1000/1600 en WebP y AVIF).
  3. Se añaden a la biblioteca y a la galería con la categoría elegida.
  4. Se pide el alt en ES y se rellena EN/PT con el mismo texto como pendiente de traducir.
- Quitar de la galería elimina la entrada y sus alts de los tres idiomas; los archivos quedan en la biblioteca.
- No hay “reemplazar foto”: se quita y se añade. Así se evita reutilizar un slug y servir una imagen vieja desde la caché del service worker.

### 2.5 Biblioteca

- Lista todas las imágenes disponibles: las de la galería y las usadas solo en servicios o casos.
- Cada imagen muestra miniatura, dimensiones, peso, variantes y número de usos.
- Filtro “sin usar”.
- Añadir imágenes sin incluirlas en la galería.
- Eliminar definitivamente solo si no está referenciada; si lo está, se listan los usos y se bloquea.
- Las eliminaciones van a la papelera, nunca a `rm` directo.

### 2.6 Reels

- Tarjetas con póster reproducible en silencio; clic para ver el video completo.
- Reordenar con arrastre; editar título y categoría por idioma.
- **Subir reel**: acepta MP4/MOV/WebM. El servidor:
  1. Normaliza a MP4 H.264, altura máxima 960, sin audio (igual que los reels actuales), `+faststart`.
  2. Genera un póster WebP en el segundo 0,5.
  3. Asigna un `version` nuevo para invalidar la caché.
- Reemplazar un reel crea un archivo nuevo y actualiza la entrada; el archivo anterior queda huérfano hasta que se limpie desde Ajustes (entonces va a la papelera). Así un cambio sin guardar nunca deja el sitio apuntando a un archivo movido.
- Borrar un reel elimina su entrada y sus textos de los tres idiomas, con confirmación, y se bloquea si algún servicio lo usa.
- El id se genera a partir del título ES (slug único).
- **Ajustes → Limpiar medios huérfanos** mueve a la papelera los videos y variantes que ya no referencia ningún JSON.

### 2.7 Servicios, mejores trabajos y skills

- **Servicios**: editar textos, tags y medios; elegir imágenes de la biblioteca o reels; ordenar medios; configurar rotación (ninguna, intervalo fijo o rango aleatorio); añadir o quitar servicios con confirmación (el diseño está pensado para cinco). El número (`01`, `02`…) se deriva del orden.
- **Mejores trabajos**: editar textos, tags, año y foto; añadir, quitar y reordenar casos. Se recomienda foto horizontal, con aviso si la relación de aspecto no es apaisada.
- **Skills**: herramientas con nombre, nivel 1–3 y área; herramientas de IA con nombre, nivel y nombre traducido opcional; soft skills con etiqueta en los tres idiomas; áreas y niveles editables. Al añadir una soft skill o un área se crean sus claves i18n en ES/EN/PT.

### 2.8 Sobre mí, contacto y CV

- **Sobre mí**: textos de la sección, cifras (valor y sufijo) y retrato del hero.
- **Retrato**: subir un PNG con transparencia; se generan `portrait-900.webp` y `portrait-1500.webp` sin recorte automático. El estudio sube el `?v=` del retrato en `index.html` para invalidar la caché. Aviso visible: “usa un PNG con fondo transparente y el encuadre ya resuelto”.
- **Contacto**: nombre, iniciales, ciudad, disponibilidad, email, teléfono visible, enlace `tel:`, WhatsApp, Instagram y sus etiquetas. Validación de email, URL y `tel:`. Si cambia el Instagram, un botón regenera el QR (`qr-instagram.svg`) con la URL actual.
- **CV**: tres ranuras (ES/EN/PT) para subir o reemplazar PDFs. Muestra nombre, peso y fecha. Enlaces de descarga actualizados en `site.json`.

### 2.9 Guardado, deshacer y conflictos

- Los cambios viven en memoria hasta **Guardar**. Ctrl+S guarda; cerrar con cambios pide confirmación.
- Deshacer/Rehacer en memoria, hasta 50 pasos, con Ctrl+Z / Ctrl+Shift+Z.
- Guardar envía solo los archivos modificados, pero el servidor valida el estado completo antes de escribir.
- Escritura todo-o-nada: si un archivo falla la validación, no se escribe ninguno.
- Escritura atómica: archivo temporal + rename.
- Antes de sobrescribir, copia los archivos afectados a `content/.backups/<timestamp>/` con un `manifest.json`.
- Si un archivo cambió por fuera (hash distinto), el guardado devuelve conflicto y ofrece recargar o sobrescribir.
- Al guardar, la vista previa se recarga sola (el estudio recarga el iframe; no depende de HMR).

### 2.10 Revisar y publicar

- **Revisar** ejecuta la validación completa y `npm test`; muestra errores (bloquean) y avisos (no bloquean).
- **Generar ZIP**:
  1. `npm run build`.
  2. Crea `publish/portafolio-netlify-AAAAMMDD-HHmm.zip` con el contenido de `dist/` y rutas con `/`.
  3. Muestra tamaño, número de archivos y botones “Abrir carpeta” y “Abrir Netlify Drop”.
  4. Si el build falla, muestra la salida de Vite y conserva el contenido guardado.
- **Ver compilado** (opcional): levanta `vite preview` en un puerto aparte y lo abre; botón para detenerlo.

## 3. Arquitectura

### 3.1 Capa de contenido

El contenido deja de vivir en módulos JS escritos a mano y pasa a JSON, que es la única fuente de verdad:

```
content/
  manifest.json        { "schemaVersion": 1 }
  site.json            identidad, contacto, redes, CV, stats, retrato
  works.json           categorías + orden/categoría de la galería
  reels.json           reels con src, póster y version
  services.json        servicios, medios y rotación
  best-works.json      casos destacados
  skills.json          herramientas, IA y soft skills
  library.json         imágenes disponibles y sus variantes (generado)
  i18n/es.json         diccionario completo
  i18n/en.json
  i18n/pt.json
  .backups/            copias automáticas (no se publica)
  .trash/              papelera recuperable (no se publica)
  .portrait-source.png PNG original del retrato (no se publica)
  legacy/              variantes retiradas (no se publica)
```

Los módulos actuales (`js/data/*.js`, `js/i18n/{es,en,pt}.js`) se convierten en envoltorios finos que importan el JSON y mantienen exactamente las mismas exportaciones y helpers. Ningún módulo de la página cambia sus imports.

- `works.js` combina `works.json` con `library.json` para seguir exportando `{ slug, w, h, cat }`.
- `services.js` resuelve las referencias de imagen a `/img/works/<slug>-1000.avif` y `.webp`, y calcula `tagCount` desde los tags ES.
- `videos.js` añade `?v=<version>` a `src` y póster.
- `site.js` exporta el objeto tal cual.
- Los diccionarios i18n se importan con `with { type: 'json' }` (Node 24 y Vite 7 lo soportan). Si Vite no lo resolviera, el respaldo es generar módulos `.js` con `export default <JSON>` desde el estudio, manteniendo el JSON como fuente.

### 3.2 Esquemas

`content/site.json`:
```json
{
  "name": "DIEGOTVISUALS",
  "initials": "DV",
  "city": "VALENCIA, VENEZUELA",
  "available": true,
  "email": "diegotvisuals@gmail.com",
  "phoneLabel": "+58 (424) 430-8107",
  "phoneHref": "tel:+584244308107",
  "whatsapp": "https://wa.me/qr/NLQKUIZXPUHNJ1",
  "whatsappLabel": "+58 (424) 430-8107",
  "instagram": "https://www.instagram.com/diegot_visuals",
  "instagramLabel": "@diegot_visuals",
  "cv": { "es": "/cv/CV-DIEGOTVISUALS.pdf", "en": "/cv/...", "pt": "/cv/..." },
  "cvName": { "es": "CV-DIEGOTVISUALS.pdf", "en": "...", "pt": "..." },
  "stats": [{ "id": "experience", "value": 5, "suffix": "+" }],
  "portrait": { "version": 4 }
}
```

`content/works.json`:
```json
{
  "categories": [{ "id": "todo" }, { "id": "retrato" }],
  "items": [{ "slug": "mg-0004", "cat": "eventos" }]
}
```

`content/library.json`:
```json
{
  "images": [
    {
      "slug": "mg-0004",
      "file": "MG 0004.jpg",
      "w": 2400,
      "h": 3600,
      "widths": [480, 1000, 1600],
      "formats": ["avif", "webp"]
    }
  ]
}
```

`content/reels.json`:
```json
[{ "id": "brand", "src": "/video/reel-1.mp4", "poster": "/video/reel-poster-1.webp", "version": 2 }]
```

`content/services.json`:
```json
[
  {
    "id": "portrait",
    "media": [{ "type": "image", "slug": "mg-7832-1" }],
    "rotate": null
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

`content/best-works.json`:
```json
[{ "id": "concert", "slug": "img-20241201-012441-550", "year": "2024" }]
```

`content/skills.json`: `{ "tools": [...], "aiTools": [...], "softSkills": [...] }` con la misma forma actual.

`content/i18n/*.json`: el objeto actual completo, incluido `worksAlts`. La forma de las tres lenguas debe ser idéntica.

### 3.3 Servidor del estudio

- `scripts/studio.mjs`: crea el servidor HTTP, monta la API y Vite en modo middleware (`appType: 'spa'`, `hmr: false` para no chocar con otro Vite), abre el navegador y escucha solo en `127.0.0.1`.
- `scripts/studio/content.mjs`: lectura, validación, hash, copias y escritura atómica.
- `scripts/studio/media.mjs`: ffmpeg/ffprobe, biblioteca, variantes, póster, retrato y PDFs.
- `scripts/studio/ffmpeg.mjs`: `probe` y codificación WebP/AVIF compartida con `npm run optimize`.
- `scripts/studio/library.mjs`: sincronización de la biblioteca y variantes.
- `scripts/studio/publish.mjs`: build, ZIP y preview compilada.
- `scripts/studio/paths.mjs`: resolución segura de rutas, slugs y nombres de archivo.
- `studio/`: HTML, CSS y JS vanilla del panel, sin framework ni build propio.
- `tests/studio-*.test.js`: pruebas de esquemas, rutas, API y reordenamiento.

### 3.4 API local

Todas las rutas exigen `Origin` de `localhost`/`127.0.0.1` y responden JSON.

| Método | Ruta | Función |
| --- | --- | --- |
| GET | `/api/content` | Contenido completo + hashes + biblioteca |
| PUT | `/api/content` | Valida el estado completo, copia y escribe los archivos cambiados |
| POST | `/api/upload?kind=image` | Guarda una imagen original y sincroniza la biblioteca |
| POST | `/api/upload?kind=video` | Transcodifica, genera póster y devuelve `{src, poster, version}` |
| POST | `/api/upload?kind=cv&lang=es` | Guarda un PDF de CV |
| POST | `/api/qr` | Regenera el SVG del QR de Instagram desde la URL actual |
| POST | `/api/portrait` | Genera el retrato y sube la versión en `index.html` |
| POST | `/api/library/delete` | Mueve a papelera si no está referenciada |
| GET | `/api/trash` | Lista la papelera |
| POST | `/api/trash/restore` | Restaura un elemento de la papelera |
| POST | `/api/trash/empty` | Vacía la papelera con confirmación |
| POST | `/api/media/clean` | Mueve a papelera los medios huérfanos |
| POST | `/api/library/refresh` | Regenera variantes y `library.json` |
| GET | `/api/backups` | Lista copias |
| POST | `/api/backups/restore` | Restaura una copia |
| GET | `/api/diagnostics` | Node, sistema y disponibilidad de ffmpeg/ffprobe |
| POST | `/api/check` | Validación + `npm test` |
| POST | `/api/build` | Build + ZIP |
| POST | `/api/preview/start` / `stop` | Vista previa compilada |

- Los cuerpos binarios se envían en crudo con `x-filename`; límite de 1,5 GB y limpieza de temporales al fallar.
- No se aceptan rutas arbitrarias: el servidor decide la carpeta destino y sanea el nombre.
- Un mutex serializa guardados y operaciones de medios para evitar carreras.

### 3.5 Medios

- **Imágenes**: fuente en `FOTOS PARA LA GALERIA DE IMAGENES`; variantes en `assets/img/works/<slug>-<ancho>.<formato>`; anchos 480/1000/1600; WebP calidad 82 y AVIF CRF 26, igual que hoy.
- `syncLibrary()` lista la carpeta, reutiliza entradas con la misma mtime, hace `ffprobe` solo de las nuevas, genera variantes faltantes y escribe `library.json`. Es idempotente y la usan tanto `npm run optimize` como el estudio.
- Las tres imágenes de servicios (`edicion`, `branding`, `diseno-grafico`) entran en la biblioteca y usan la variante de 1000 px; se retira el pipeline separado de 800/1200.
- **Reels**: salida en `assets/video/`, MP4 H.264, altura máxima 960, CRF 28, `maxrate 300k`, sin audio, `+faststart`; póster WebP en el segundo 0,5.
- **Retrato**: PNG de origen guardado como `content/.portrait-source.png`; salida `portrait-900.webp` y `portrait-1500.webp` con transparencia, sin recorte.
- **CV**: PDFs en `assets/cv/` con nombres estables por idioma.
- **QR**: `assets/img/qr-instagram.svg` se regenera con la URL actual; el service worker no cachea SVG para no servir un QR viejo.
- Los archivos reemplazados o eliminados se mueven a `content/.trash/<timestamp>/` conservando su ruta relativa. Ni la papelera ni el PNG de origen se publican: `assets/` es el `publicDir` de Vite.

### 3.6 Publicación

- `npm run build` sin cambios de configuración.
- ZIP con `tar.exe -a -c -f <zip> -C dist .` (Windows 10+), rutas con `/`; salida en `publish/`.
- No se guardan credenciales ni tokens.
- El ZIP no incluye `studio/`, `content/`, `scripts/`, `tests/` ni `docs/`.

## 4. Validación

### 4.1 Errores (bloquean guardar y publicar)

- JSON inválido o esquema incompleto.
- Campos obligatorios vacíos: identidad, contacto, títulos y párrafos de sección.
- Email, URL o `tel:` inválidos.
- Slug duplicado o con formato inválido (`^[a-z0-9]+(?:-[a-z0-9]+)*$`).
- Referencia a una imagen o reel inexistente.
- Categoría de galería inexistente o `todo` ausente.
- Ids duplicados de reel, servicio, caso, herramienta o soft skill.
- Diccionarios ES/EN/PT con forma distinta.
- Placeholder requerido ausente en un texto.
- Archivo referenciado que no existe en disco.

### 4.2 Avisos (no bloquean)

- Traducción idéntica al español o vacía (se usa el fallback ES).
- Alt de galería pendiente en EN/PT (se rellena con ES al añadir).
- Título SEO > 60 o descripción > 160 caracteres.
- Caso destacado con foto vertical.
- Imagen de biblioteca sin usar.
- Servicio con un número distinto de tags entre idiomas.
- Reel con peso > 15 MB o imagen > 8 MB.

### 4.3 Verificación

- `Revisar` muestra errores con enlace a la sección y campo culpables.
- `npm test` sigue siendo la red de seguridad de datos e i18n.
- Se añaden pruebas de: esquemas, round-trip de la migración, rutas seguras, backups, papelera, reordenamiento y API.
- Verificación manual con Playwright: añadir dos fotos, reordenar, guardar, comprobar la galería; borrar y restaurar; subir un reel corto; cambiar contacto y textos en tres idiomas; generar ZIP y revisar su contenido.

## 5. Seguridad y recuperación

- El servidor escucha solo en `127.0.0.1` y rechaza orígenes externos.
- Sin autenticación: es una herramienta local de un solo usuario; el riesgo se acepta y se documenta.
- Sin acceso a rutas fuera del proyecto; nombres saneados y destinos fijos.
- Copia automática antes de cada guardado; 50 copias como máximo.
- Papelera con restauración; vaciarla exige confirmación escrita.
- La migración guarda una copia de los archivos reemplazados en `docs/superpowers/backups/2026-11-15-pre-studio/`.
- El estudio nunca escribe en `dist/` salvo el build.
- Si ffmpeg no está disponible, el estudio arranca en modo solo texto y muestra el error en las acciones de medios.
- Si el guardado se interrumpe, el archivo temporal se descarta y el original queda intacto.

## 6. Migración

1. Copiar `js/data/`, `js/i18n/{es,en,pt}.js`, `scripts/optimize-images.mjs`, `scripts/optimize-services.mjs` y `package.json` a la carpeta de respaldo.
2. Ejecutar `scripts/migrate-content.mjs`, que importa los módulos actuales y escribe los JSON con `JSON.stringify(…, null, 2)`.
3. Sustituir los módulos por envoltorios finos.
4. Ajustar `optimize-images.mjs` para escribir `content/library.json` y reutilizar la lógica de `syncLibrary()`.
5. Ejecutar `npm test` y comparar: 89 fotos, 5 reels, 5 servicios, 8 casos, 7 herramientas, 5 herramientas de IA, 8 soft skills y los mismos textos.
6. `npm run build` y comparar el tamaño de `dist` con el actual (≈71,6 MB / 576 archivos).

No se migran assets: los archivos y sus rutas se conservan. Las variantes 800/1200 de servicios se mueven a `content/legacy/services/` al final (no se publican) y el sitio usa las de 1000 px de la biblioteca.

## 7. Riesgos y límites

- **Migración**: cualquier diferencia de valores rompe textos o medios. Mitigación: respaldo, round-trip y tests actuales sin cambios.
- **Import attributes JSON**: si Vite 7 no los resolviera, se usa el respaldo de módulos generados; se decide en la primera tarea con una prueba mínima.
- **Caché del service worker**: las imágenes nuevas usan slugs nuevos y los reels suben `version`; el retrato sube `?v=`. No se reemplazan archivos con el mismo nombre.
- **Volumen de medios**: 71,6 MB de assets; subir videos grandes puede tardar. Se muestra progreso y se limpian temporales.
- **Windows**: `tar.exe` y ffmpeg son requisitos; el estudio muestra diagnóstico si faltan.
- **Doble instancia**: el primer estudio toma 4317; si está ocupado, el siguiente usa 4318/4319. El riesgo de dos instancias se cubre con la validación de hashes: la segunda guarda recibe conflicto y no pisa los cambios de la primera.
- **El estudio no edita layout**: cambios de estructura siguen requiriendo código.

## 8. Fases

1. **Base**: respaldo, migración a JSON, biblioteca, servidor y shell del estudio, panel de Trabajo y Biblioteca, guardado con copias.
2. **Contenido**: Reels, Servicios, Mejores, Skills, Sobre mí, Contacto, CV y textos.
3. **Cierre**: validación completa, papelera/restauración, build + ZIP + preview compilada, pruebas de extremo a extremo, documentación y ZIP de Netlify regenerado.

## 9. Decisiones

- **Estudio local, no CMS**: cero cuentas, cero costo y cero backend en producción; reutiliza Node, Vite y ffmpeg.
- **JSON como fuente de verdad**: el estudio no genera código; solo datos. Menos riesgo que serializar módulos JS.
- **Biblioteca única**: una imagen se sube una vez y se reutiliza en galería, servicios, casos y retrato.
- **Guardado explícito**: el usuario decide cuándo escribir; las copias y la papelera cubren el error humano.
- **ZIP + Netlify Drop**: se mantiene el flujo actual y se evita guardar credenciales.
- **Sin reemplazo de imágenes con el mismo slug**: slugs nuevos o `version` evitan la caché del service worker.
- **Diseño y estructura fuera de alcance**: el estudio edita contenido, no el layout.
