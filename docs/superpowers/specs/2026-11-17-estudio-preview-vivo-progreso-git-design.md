# Estudio — Edición en vivo, progreso de Netlify y respaldo Git

- **Fecha:** 2026-11-17
- **Estado:** propuesto y aprobado en conversación
- **Ámbito:** estudio local (`studio/`, `scripts/studio/`, `content/`, raíz del proyecto)
- **Entrega:** tres bloques independientes, cada uno con plan propio

## 1. Contexto

El estudio ya resalta en la vista previa el campo enfocado (`preview.js`), pero no
actualiza el texto mientras se escribe. El despliegue a Netlify es una única
llamada que bloquea la UI y solo muestra un toast al terminar. El proyecto no
tiene repositorio git, así que no hay respaldo versionado ni copia remota.

## 2. Decisiones aprobadas

- **Repo:** GitHub privado, creado con GitHub CLI (`gh`, ya autenticado como
  DiegoT34 con scope `repo`). Sin tokens nuevos en el proyecto.
- **Auto-push:** al completar correctamente un deploy a Netlify, el servidor
  hace commit de los cambios y push a `origin`. Si el push falla, el deploy no
  se revierte y se muestra el aviso.
- **Vista en vivo:** todos los campos visibles con ruta conocida (i18n y site)
  actualizan el DOM del iframe al escribir; sin cambios en `js/`, `css/` ni
  `index.html` del sitio publicado.
- **Progreso:** fases reales del deploy reportadas por el servidor.
- El botón **Subir** sigue pidiendo confirmación mediante el checklist.
- Sin deploy real, sin push real y sin gasto durante las pruebas.

## 3. Bloque A — Edición en vivo en la vista previa

### A.1 Experiencia

Al escribir en cualquier campo, la preview muestra el nuevo texto en el sitio,
hace scroll al elemento y lo resalta 2,5 s. No hace falta Guardar para verlo.
Al recargar el iframe se reaplican los valores actuales del store.

### A.2 Arquitectura

`studio/preview.js` gana `applyText(path, value)`:

- Accede a `getFrame()?.contentDocument` (mismo origen).
- Busca `[data-i18n="<path>"]`, `[data-i18n-html="<path>"]` y
  `[data-i18n-attr*="<path>"]`.
- Para `data-i18n`: `textContent = value`.
- Para `data-i18n-html`: `innerHTML = value` (los textos ya vienen con HTML
  seguro del estudio).
- Para `data-i18n-attr`: reemplaza solo el valor del atributo indicado.
- Rutas de array (`marquee.roles.0`, `worksAlts.<slug>`) se resuelven por el
  selector directo del atributo.
- Si el frame está cargando, guarda una cola de cambios y los aplica en `onLoad`.
- Si no hay elemento, no hace nada y no lanza error.

`studio/fields.js` añade `path` a `textField`/`titleField` y dispara
`onLive(path, value)` en el evento `input` (sin debounce). Los paneles pasan
`ctx.previewText` como `onLive`.

### A.3 Pruebas

- `tests/studio-preview.test.js`: `applyText` con fake iframe actualiza nodos
  i18n/html/attr, encola si `readyState==='loading'` y no falla si no hay nodo.
- Manual: escribir en `hero.rolesText` y en un campo de contacto; ver el cambio
  en la preview y el scroll.

## 4. Bloque B — Panel de progreso real de Netlify

### B.1 Experiencia

Al pulsar **Publicar ahora** se abre un panel flotante de subida (no un diálogo
modal) con:

- Lista de pasos: **Construyendo**, **Preparando archivos**, **Subiendo cambios**,
  **Esperando a Netlify**, **Publicado**.
- Fase actual con animación de carga (punto/barra pulsante).
- Barra de progreso general y mensajes rotativos informativos mientras trabaja.
- Animación de finalización (check) y de error (cruz + mensaje de Netlify).
- Botón **Cerrar** al terminar; el panel se oculta solo tras 4 s si todo fue bien.

### B.2 Arquitectura

Nuevo `scripts/studio/deploy-job.mjs` con un mapa en memoria de trabajos:

- `createJob()` → `{ id }`.
- `runDeployJob({ id, root, file, fetchImpl, onPhase })` ejecuta `publish()` y
  `deployToNetlify()` y va actualizando `phase`, `log`, `progress` y `result`.
- `getJob(id)` devuelve una copia.

`deployToNetlify` acepta `onPhase(phase, detail)`; las fases se emiten en los
puntos reales: antes de `publish`, tras el build, al crear el deploy, en cada
lote de archivos required, al esperar `ready` y al terminar.

Rutas en `server.mjs`:

- `POST /api/netlify/deploy/start` → crea trabajo, lanza el worker sin esperar,
  devuelve `{ id }`.
- `GET /api/netlify/deploy/status?id=…` → `{ phase, progress, log, done, error, result }`.

Estas dos rutas deben quedar **fuera de la cola serializada** del servidor para
que el sondeo no espere a que termine el deploy. El resto de rutas siguen igual.

`studio/upload-progress.js` dibuja el panel, hace polling cada 700 ms y gestiona
las tres animaciones. `studio.js` sustituye la llamada directa a
`api.netlifyDeploy()` por `api.netlifyDeployStart()` + panel.

### B.3 Pruebas

- `tests/studio-deploy-job.test.js` con `publish`/`deployToNetlify` simulados:
  fases en orden, progreso monótono, error sin marcar `done`.
- Manual con `fetch` simulado: ver fases avanzar, éxito y error.

## 5. Bloque C — Repositorio privado y auto-push

### C.1 Configuración inicial (acción única)

- `git init` en la raíz del proyecto.
- `.gitignore`: `node_modules/`, `dist/`, `publish/`, `.playwright-mcp/`,
  `.superpowers/`, `*console-*.log`, `.env`, `content/.backups/`,
  `content/.trash/`.
- Commit inicial con todos los archivos del proyecto (estudio + página + docs).
- `gh repo create <nombre> --private --source=. --remote=origin --push` usando
  la sesión de GitHub CLI. El nombre se confirma antes de crear el repo remoto.
- No se guarda ninguna credencial en el proyecto.

### C.2 Auto-push al publicar

Tras un deploy correcto, `scripts/studio/git-sync.mjs`:

- `git add -A`, `git diff --cached --quiet` → si no hay cambios, no hace commit.
- `git commit -m "deploy: <YYYY-MM-DD HH:mm>"`.
- `git push origin HEAD` (rama actual).
- Devuelve `{ committed, pushed, output }`.

Si falla, `runDeploy` muestra el estado del deploy como correcto y un aviso
“Publicado en Netlify, pero no se pudo actualizar el repositorio” con el error.

El checklist de **Antes de publicar** añade una línea informativa: “Al publicar
se actualizará el repositorio privado”.

### C.3 Pruebas

- `tests/studio-git-sync.test.js` con `execFile` simulado: sin cambios → sin
  commit; con cambios → commit + push; error de push → resultado con error.
- Manual: simular deploy y comprobar la ruta sin hacer push real; verificar con
  `git status` y `git log` tras la configuración inicial (que sí se ejecuta una
  vez con permiso del usuario).

## 6. Orden y reglas comunes

Bloque A → B → C. Cada bloque: spec → plan → ejecución con TDD → verificación en
navegador → entrada en el ledger. Suite siempre verde. CSS con `?v=` nuevo por
bloque. Sin deploy, push ni gasto reales en pruebas.
