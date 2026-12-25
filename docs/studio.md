# Estudio local de contenido

El estudio es un editor local para el portafolio. Cambia el contenido real del
proyecto, muestra una vista previa del sitio y prepara el ZIP de respaldo. No
se publica: solo existe mientras ejecutas `npm run studio` en tu PC.

## Requisitos

- Node.js 20.19 o superior (probado con Node 24).
- ffmpeg y ffprobe incluidos en `tools/` (no hace falta instalarlos ni tenerlos en el PATH).
- Windows 10 o superior para `ABRIR ESTUDIO.bat` y el ZIP con `tar.exe`.
- `cloudflared` en el PATH solo para `CLOUDFLARE TEST.bat`.
- Git en el PATH y credenciales de GitHub (`~/.git-credentials` con tu token)
  solo si quieres usar **Subir** (publicación automática).

## Cómo abrirlo

- Doble clic en `ABRIR ESTUDIO.bat`: arranca la página (`http://localhost:5173/`)
  y el estudio (`http://127.0.0.1:4317/estudio-x7k2/`) y abre las dos pestañas.
- O en una terminal:

```bash
npm run studio
```

Se abre `http://127.0.0.1:4317/estudio-x7k2/`. Si el puerto está ocupado,
prueba 4318 y 4319. La API solo escucha en `127.0.0.1`.

## Modo serverless (GitHub Pages)

El estudio también se publica junto al sitio: ábrelo en
<https://diegot34.github.io/portafolio-diegotvisuals/estudio-x7k2/> desde
cualquier navegador, sin node ni git. Es **privado**: la carpeta `estudio-x7k2/`
es la URL oculta y un portón pide contraseña (`estudio2026`; cámbiala en
`estudio-x7k2/access.js` y haz commit):

- **Lee** `content/` de la API de GitHub (o de los archivos servidos si no
  hay token).
- **Guarda y sube** con commits reales vía Git Data; Actions republica el
  sitio en ~2 minutos. En este modo *cada Guardar publica*.
- **Fotos, retrato y hero** se codifican en el navegador (canvas → WebP/AVIF).
- **Vídeos** se comprimen con ffmpeg.wasm (~30 MB la primera vez).
- **Token**: un PAT de GitHub (scope `repo`) se pide al primer uso y vive en
  localStorage del navegador. Sin token el estudio es de solo lectura.
- **Solo local**: `npm test` (Revisar), ZIP de respaldo, copias `.backups`,
  vista previa compilada y ffmpeg nativo.

El modo local sigue siendo el más completo (ffmpeg nativo, pruebas, ZIP);
el serverless permite editar desde cualquier máquina sin instalar nada.

## Cerrar y probar desde fuera

- `CERRAR ESTUDIO.bat`: pide confirmación y cierra la página (5173/5174), el
  estudio (4317–4319), la vista previa compilada (4173/4174) y el túnel de
  Cloudflare del proyecto.
- `CLOUDFLARE TEST.bat`: menú para **abrir**, **cerrar** o **ver el estado** de
  un túnel rápido de Cloudflare hacia `http://localhost:5173`.
  - La URL `https://...trycloudflare.com` aparece en la ventana
    “Cloudflare Portafolio”; cópiala y compártela.
  - No apuntes el túnel al 4317: el estudio no tiene login y quedaría expuesto.
  - Requiere `cloudflared` en el PATH. Si falta, el .bat muestra el enlace de
    descarga.

## Qué puedes editar

| Sección | Contenido |
| --- | --- |
| **Inicio** | Hero, marquesina, navegación, SEO, pie y retrato del hero |
| **Trabajo** | Fotos: añadir desde archivo o biblioteca, reordenar, categoría, alt ES/EN/PT; textos y categorías de la sección |
| **Reels** | Subir, reemplazar, reordenar, eliminar; título y categoría por idioma |
| **Servicios** | Textos, tags, medios ordenables, rotación, añadir/quitar servicios |
| **Mejores** | Casos: textos, tags, año, foto, orden, añadir/quitar |
| **Skills** | Herramientas, IA, soft skills, áreas y niveles |
| **Sobre mí** | Textos, párrafos, pilares y cifras |
| **Contacto** | Identidad, email, teléfono, WhatsApp, Instagram y QR |
| **CV** | Subir o reemplazar los tres PDFs |
| **Biblioteca** | Todas las imágenes, usos, alta, baja, añadir a la galería |
| **Ajustes** | Carrusel flotante, diagnóstico, cobertura, copias, papelera y mantenimiento |

Los textos de accesibilidad (`a11y.*`), los mensajes del sistema y las
plantillas de aria quedan fijos. Los alts de la galería sí se editan.

## Interfaz del estudio

- **Ocultar vista / Mostrar vista** está en la cabecera. Al ocultar la vista
  previa, todo el ancho libre pasa al editor y el estado se recuerda en el
  navegador.
- **Abrir página** abre el sitio completo en una pestaña nueva.
- Los selectores de imágenes y reels abren una **ventana flotante** con
  miniaturas, buscador y selección múltiple. Nunca se elige a ciegas por nombre.
- En los paneles con pestañas de idioma, al editar EN o PT cada campo muestra la
  referencia **ES** y un botón **Copiar de ES**. Las categorías, los tags y los
  textos de accesibilidad se editan con los tres idiomas a la vista. Los tags
  también muestran la referencia ES y **Copiar de ES** en EN/PT.

## Fondo del hero

En **Inicio → Fondo del hero** puedes cambiar la imagen que se revela con el
cursor detrás del fondo negro.

- **Subir fondo** acepta JPG, PNG o WebP de hasta 25 MB.
- **Elegir de biblioteca** reutiliza una foto ya subida.
- El estudio recorta a 3:2 y genera AVIF/WebP de 1200 y 2000 px.
- La imagen se guarda al momento; para que salga en la web hay que publicar.

## Estado de publicación

La cabecera muestra **Publicado**, **Cambios sin publicar** o **Sin registro**.
El estado lo calcula git: **Cambios sin publicar** si hay archivos modificados
sin guardar en git o commits sin enviar; **Publicado** si el repositorio
coincide con el contenido local; **Sin registro** si el repo aún no tiene
commits que comparar.

## Recordar el estado

El estudio recuerda el panel, la pestaña de idioma, el filtro y el scroll en
`localStorage`. Al usar Deshacer o Rehacer se conserva el contexto.

## Deshacer borrados

Al quitar una foto, un servicio o un caso, el aviso ofrece **Deshacer** durante
5 segundos. Restaura el último cambio completo.

## Resumen

Al abrir el estudio aparece **Resumen** con tarjetas de fotos, alts pendientes,
traducciones pendientes, servicios, casos y reels. Cada tarjeta abre su panel.

## Orientación visual

- Los botones de la navegación pueden mostrar `errores/avisos` del último
  **Revisar** o del estado de publicación; al pulsar el contador se abre el
  informe filtrado a ese panel.
- Al enfocar un campo editado (por ejemplo `hero.rolesText` en Inicio o una
  fila de Traducciones), la vista previa hace scroll y resalta ese texto en el
  sitio durante 2,5 s. Las rutas que no existen en el sitio no hacen nada.
- El botón de vista previa cicla **normal → flotante → oculto** y recuerda el
  estado. En flotante, el iframe queda como una ventana pequeña abajo a la
  izquierda.
- En **Ajustes → Cobertura de traducciones** hay barras por idioma.
- En los paneles con pestañas, **Copiar todo desde ES** rellena el idioma
  activo; en Traducciones, **Copiar EN → PT** rellena los pendientes desde el
  inglés. Ambas acciones se deshacen de una vez.

## Edición en vivo y respaldo

Al escribir en un campo, la vista previa muestra el texto al instante, hace
scroll a esa zona y la resalta. Funciona en todos los paneles con textos:
Inicio, Trabajo, Reels, Servicios, Mejores, Skills, Sobre mí, Contacto y
Traducciones, incluidos los tags y los alts. Si el iframe estaba recargando, el
cambio se aplica al cargar. Si la vista previa está oculta, no puede desplazarse:
actívala con **Mostrar vista** o el modo flotante.

Durante la publicación aparece un panel con los pasos reales (construyendo,
preparando, creando commit, enviando a GitHub y listo), barra de progreso y
animaciones de carga, éxito y error.

El proyecto vive en el repositorio público `DiegoT34/portafolio-diegotvisuals`.
Al publicar se hace commit y push; después **GitHub Actions** compila el sitio
con Vite y lo publica en GitHub Pages (~2 minutos). El repositorio git vive
dentro del proyecto (`.git` en la misma carpeta, sobre la unidad persistente
`I:`); las credenciales de git se guardan en `~/.git-credentials` de tu PC.

## Carrusel flotante de fotos

Bajo la galería de Trabajo hay una franja de fotos que desfilan hacia la
derecha con un leve vaivén. Al cargar se elige una muestra aleatoria de la
biblioteca y se duplica para que el giro sea continuo; al pulsar una foto se
abre el visor.

En **Ajustes → Carrusel flotante de fotos** puedes activarlo o desactivarlo,
ajustar la velocidad (segundos por vuelta), el número de fotos y el tamaño de
los cuadros, elegir si salen de toda la biblioteca o solo de la galería, y
seleccionar slugs concretos. **Usar todas** vuelve al origen elegido. Los
cambios se guardan con el botón **Guardar** y se ven al recargar la página.
Si el sistema pide reducir movimiento, los cuadros se muestran quietos.

## Traducción automática (IA)

En **Ajustes → Traducción automática (IA)** pega una clave de **DeepL** y pulsa
**Guardar clave** (se guarda solo en tu PC, nunca se sube ni se publica).
Después, en **Traducciones** puedes usar **Traducir pendientes con IA** para
enviar los textos pendientes a DeepL. El estudio muestra siempre un diálogo con
el proveedor, el idioma, el número de textos y el aviso de coste antes de
traducir. Cancelar no llama a la API ni cambia nada.

Cada traducción se aplica como **un solo paso** (“Traducir con IA”) y se puede
deshacer con Ctrl+Z o desde el historial. La llamada preserva los placeholders
`{...}` y, si la respuesta no los conserva, no se aplica nada. No hay traducción
automática en segundo plano: solo ocurre cuando pulsas el botón y confirmas.

**Traducciones** (después de Contacto) reúne lo que falta por traducir:

- Pestañas **EN/PT**, con **Solo pendientes** activado por defecto.
- Pendiente es un texto vacío o igual al español; se excluyen las cadenas
  cortas y los textos fijos que tampoco avisan en **Revisar**.
- Filtro por sección y búsqueda sin acentos.
- Cada fila muestra la ruta legible, la referencia ES y el campo editable, con
  **Copiar de ES**. Cada sección tiene su progreso `12/18` y **Copiar todo de
  ES**.
- La pestaña **Fotos** separa los cientos de alts de los textos de sección.
  Aquí un alt pendiente es el que está vacío o es igual al español, sin
  exclusiones.

## Buscar en el estudio

**Ctrl+K** (o Cmd+K) abre la paleta de comandos. Busca secciones, fotos por slug
y alt, servicios y casos por título ES, y acciones (Guardar, Revisar, Generar
ZIP, Subir, Abrir página, Ocultar/Mostrar vista e Ir a Ajustes). La búsqueda
ignora acentos y mayúsculas; flechas y Enter ejecutan, Escape cierra. Al elegir
una foto, servicio o caso se abre su panel y se resalta el elemento.

## Acciones en lote en Trabajo

- **Seleccionar todo** marca las fotos del filtro activo; **Limpiar** quita la
  selección.
- **Alt en lote** pide un texto base, muestra los tres primeros resultados y
  puede copiarlos también a EN/PT. Numera en orden de galería (`Sesión de bodas
  1`, `Sesión de bodas 2`…). Todo se deshace de una vez.
- **Quitar seleccionadas** elimina las fotos y sus alts con aviso **Deshacer**.

## Reemplazar una foto

En **Biblioteca**, cada tarjeta tiene **Reemplazar foto**. Subes un archivo
JPG/PNG/WebP y el estudio crea una imagen nueva con slug nuevo, actualiza
galería, servicios, casos y alts, y deja la foto anterior en la biblioteca como
sin usar. Antes de aplicar se muestra una comparativa **Antes/Después** y los
usos que se van a mover. No se sobrescribe ningún archivo con el mismo nombre,
así que no hay cachés antiguas.

## Trabajo a escala

Con muchas fotos, **Trabajo** añade:

- **Buscador** por slug o texto alternativo en cualquier idioma, combinable con
  la categoría y con los chips **Sin alt**, **Sin usar** y **Duplicados**.
- **Cuadrícula / Tabla**: la tabla muestra foto, categoría, alt, usos y
  acciones; el alt se edita en la propia fila. La preferencia se recuerda.
- **Atajos**: `J`/`K` recorren las fotos, `Enter` abre el alt, `Supr` quita la
  foto y `1`…`9` asignan una categoría. No actúan mientras escribes en un campo.
- **Vista ampliada al pasar el cursor** por una foto, sin abrir el lightbox.
- Las listas largas se renderizan por trozos mientras haces scroll; la
  selección y los filtros siguen aplicando a todas las fotos.

## Duplicar un servicio o un caso

Los editores de **Servicios** y **Mejores** tienen **Duplicar**. Crean una copia
justo después del original con id único (`<id>-copia`, `<id>-copia-2`…), los
mismos medios, tags y textos en ES/EN/PT, y ` (copia)` añadido al título en
español. Se deshace con Ctrl+Z.

## Usos clicables en Biblioteca

Los usos de cada foto dejan de ser texto y se vuelven botones: **Galería**,
**Servicio · título** y **Caso · título**. Al pulsarlos se abre el panel
correspondiente y se resalta el elemento durante 2,5 segundos.

## Añadir fotos

1. **Trabajo → Añadir fotos** y elige uno o varios JPG/PNG/WebP.
2. Se copian a `FOTOS PARA LA GALERIA DE IMAGENES/` con un nombre seguro.
3. Se generan las variantes 480/1000/1600 en WebP y AVIF.
4. Se añaden a la biblioteca y a la galería con la categoría del filtro activo.
5. El alt se rellena en ES y se copia a EN/PT como pendiente de traducir.

Antes de copiar el archivo se calcula su SHA-256. Si esa misma imagen ya está en
la biblioteca (aunque tenga otro nombre), la subida se bloquea con un aviso que
indica el archivo existente; no se crea ninguna copia.

También puedes usar **Trabajo → Desde biblioteca**: se abre el selector
flotante con las fotos que aún no están en la galería. Puedes marcar varias y
añadirlas de una vez a la categoría del filtro activo.

Para volver a poner una foto que quitaste de la galería, usa **Biblioteca →
Añadir a galería**. No reemplaces una foto conservando el mismo nombre: usa un
nombre nuevo.

## Crear categorías

En **Trabajo → Categorías** escribe el nombre de la nueva categoría y pulsa
**Crear categoría** (o Enter). El estudio genera el identificador solo
(por ejemplo, “Fotografía de moda” → `fotografia-de-moda`) y copia el nombre a
ES, EN y PT; después puedes traducir cada idioma en los campos de la misma
sección.

- La categoría nueva aparece al momento en los filtros y en el desplegable
  **Aplicar categoría**.
- Para cambiar el orden, arrastra el asa ⠿ de una categoría y suéltala antes o
  después de otra; **Todo** queda siempre primero. Con el foco en el asa,
  **Alt + ↑/↓** también la mueve. El orden se aplica a los filtros del sitio y
  al desplegable.
- El aviso ofrece **Deshacer** durante 5 segundos: elimina la categoría y sus
  etiquetas, pero no toca las fotos.
- No se permiten identificadores repetidos ni nombres que no generen un
  identificador válido (letras, números y guiones).
- Renombrar o eliminar una categoría todavía no está disponible; para eso,
  edita `content/works.json` con una copia previa.

## Reels

**Reels → Subir reel** acepta MP4/MOV/WebM. El servidor lo normaliza a MP4
H.264 vertical (altura máxima 960, sin audio, `+faststart`), genera un póster
WebP y asigna una versión nueva. Reemplazar conserva el id y los textos, y
actualiza los servicios que usaran ese reel.

Los archivos viejos no se borran al momento: quedan como huérfanos hasta que
uses **Ajustes → Limpiar medios huérfanos**, que los mueve a la papelera. Así un
cambio sin guardar nunca deja el sitio apuntando a un archivo movido.

## Retrato del hero

**Inicio → Retrato del hero** acepta un PNG con transparencia y el encuadre ya
resuelto. Se generan `portrait-900.webp` y `portrait-1500.webp` sin recorte
automático. El estudio sube el `?v=` en `index.html` para invalidar la caché. El
PNG original se guarda en `content/.portrait-source.png`.

## CV

**CV** tiene tres ranuras (ES/EN/PT). Muestra el nombre, el peso y la fecha. Al
reemplazar un PDF, el anterior se guarda en la papelera. Los PDFs se suben ya
maquetados.

## Guardar, deshacer y copias

- Los cambios viven en memoria hasta **Guardar** (Ctrl+S).
- **Deshacer** (Ctrl+Z) y **Rehacer** (Ctrl+Shift+Z), hasta 50 pasos.
- Al guardar, el servidor valida todo el contenido antes de escribir.
- Cada archivo se escribe con temporal + rename; si algo falla, se restaura.
- Antes de sobrescribir se guarda una copia en `content/.backups/<fecha>/`.
  Se conservan las 50 más recientes.
- Si un archivo cambió por fuera, el guardado avisa y permite sobrescribir.

## Papelera y restauración

- Las imágenes eliminadas y los PDFs reemplazados van a `content/.trash/`.
- **Ajustes → Papelera** permite restaurar o vaciar (escribe `VACIAR`).
- **Ajustes → Copias** permite restaurar una copia completa; recarga el estudio.
  El botón **Comparar** muestra, sin restaurar, los archivos de la copia y cuáles
  están iguales, distintos o ausentes en el contenido actual.

## Revisar y publicar

- **Revisar** valida el contenido y ejecuta `npm test`. Los errores bloquean;
  los avisos no.
- **Generar ZIP** ejecuta el build y deja un respaldo en
  `publish/portafolio-AAAAMMDD-HHmm.zip`.
- **Abrir carpeta** muestra el ZIP en el Explorador.
- **Ver en GitHub** abre el repositorio del portafolio.
- **Ver compilado** levanta `vite preview` en el puerto 4174; se detiene desde
  el mismo diálogo.

El ZIP contiene solo `dist/`, con rutas `/`. No incluye `estudio-x7k2/`, `content/`,
`scripts/`, `tests/` ni `docs/`.

## Publicación en GitHub

El botón **Subir** de la cabecera publica el sitio en GitHub:

1. El estudio lee el remoto `origin` con git y muestra en **Ajustes →
   Publicación en GitHub** el repositorio, el sitio
   (`https://diegot34.github.io/portafolio-diegotvisuals/`), el último commit y
   enlaces al repo, al historial y a Actions.
2. Al pulsar **Subir** se abre **Antes de publicar** y, tras confirmar, el
   estudio:
   - construye `dist/` y un ZIP de respaldo,
   - hace `git add -A` + `git commit` + `git push origin master`.
3. **GitHub Actions** compila el sitio con Vite y lo publica en GitHub Pages
   (~2 minutos). El progreso se ve en la pestaña Actions del repositorio.

No hay créditos ni límite mensual: GitHub Actions y Pages son gratuitos en
repositorios públicos.

### Credenciales y seguridad

- Las credenciales de git viven **solo en tu PC**, en `~/.git-credentials`
  (token de GitHub), fuera del proyecto. No se publican ni viajan al navegador.
- El token es de cuenta: trátalo como una contraseña. Si se filtra, revócalo en
  GitHub y genera otro.
- No apuntes el túnel de Cloudflare al 4317: el estudio no tiene login.

## Mini panel de carga

Al subir cualquier archivo (fotos, reels, retrato, fondo del hero o CV) aparece
un panel flotante abajo a la derecha con:

- **Total**: archivos de la cola.
- **Hechas**: subidas terminadas.
- **Pendientes**: los que siguen en cola o subiendo.

Hay una barra de progreso y una lista con los últimos archivos y su estado. La
cola va de uno en uno en orden de llegada; si una subida falla se marca con el
error, las siguientes continúan y el panel se queda visible. Cuando todo va
bien, se oculta solo 2,5 segundos después.

## Borrador y confianza

- Si dejas cambios sin guardar, el estudio guarda un **borrador** en tu
  navegador cada 5 segundos. Al volver a abrirlo aparece un aviso para
  **Recuperar borrador** o **Descartar**. El borrador se borra al guardar.
- El botón **≡** junto a Deshacer abre el **historial de cambios**: puedes ver
  qué hiciste y volver hasta cualquier paso. Los avisos dicen, por ejemplo,
  “Deshacer: Alt en lote”.
- Los campos con problemas conocidos muestran un aviso suave (alt vacío, email
  o URL inválidos) sin impedir guardar.
- Junto a **Subir**, la cabecera muestra **Listo para publicar**, **N avisos**
  o **N bloqueantes**, calculado en segundo plano tras guardar.
- En el mini panel de carga, una subida fallida ofrece **Reintentar** y
  **Limpiar** sin recargar.

## Historial de subidas

El historial vive en GitHub: cada **Subir** es un commit. El bloque
**Ajustes → Publicación en GitHub** enlaza al repositorio, al
**historial de commits** (`/commits/master`) y a **Actions**, donde se ve cada
compilación y publicación del sitio.

## Antes de publicar

**Subir** abre **Antes de publicar** con bloqueantes (cambios sin guardar,
errores de validación o remoto de GitHub ausente), avisos (traducciones, alts,
originales grandes y textos iguales al ES) e información (sitio en GitHub
Pages y último commit). Con bloqueantes no se puede publicar; solo con avisos el
botón dice **Publicar con avisos**. Cancelar no publica nada.

## Qué no edita

- El diseño, el CSS, el HTML estructural o el orden de las secciones.
- El contenido interno de los PDFs del CV.
- El recorte o montaje de video: solo comprime y normaliza.
- La traducción automática: avisa de lo que falta y permite copiar de ES.

## Problemas frecuentes

- **Puerto ocupado:** el estudio prueba 4317, 4318 y 4319.
- **ffmpeg ausente:** si falta `tools/ffmpeg.exe` o `tools/ffprobe.exe`, el
  estudio busca los ejecutables en el PATH. Si no están en ninguno de los dos
  sitios, el diagnóstico lo marca en rojo y los medios quedan deshabilitados,
  aunque textos, contacto, CV y ZIP siguen funcionando.
- **Conflicto al guardar:** otro proceso cambió un JSON. Elige sobrescribir o
  recarga el estudio.
- **Caché del service worker:** las fotos nuevas usan un slug nuevo y los reels
  y el retrato suben `?v=`. Si vuelves a subir una foto eliminada con el mismo
  nombre, usa otro nombre o fuerza recarga (Ctrl+F5). Los SVG (QR) no se cachean.
- **ZIP bloqueado:** ciérralo en el Explorador o en el programa que lo tenga
  abierto y vuelve a generarlo.

## Dónde están los datos

- `content/`: fuente de verdad (JSON, copias y papelera). No se publica.
- `assets/`: carpeta pública (imágenes, videos, CV, QR, `sw.js`). Todo lo que
  pongas aquí se publica.
- `FOTOS PARA LA GALERIA DE IMAGENES/`: originales de trabajo. No se publican.
- `publish/`: ZIP listos para Netlify. No se publican como carpeta.
