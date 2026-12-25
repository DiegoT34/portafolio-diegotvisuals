# AI-CONTEXT.md — cerebro del repositorio

> **Para la IA que lee esto:** este archivo describe el repo `DiegoT34/portafolio-diegotvisuals`
> con alto detalle: propósito, arquitectura, decisiones, entorno, convenciones y trampas.
> Léelo completo antes de tocar nada; luego consulta los docs específicos que enlaza §12.
> Idioma del proyecto: **español** (código, comentarios y docs). Respondele al dueño en español.

---

## 1. Qué es este repositorio

**DIEGOTVISUALS** es el portafolio creativo de **Diego (DiegoT34)**: fotógrafo, filmmaker y
diseñador gráfico de **Valencia, Venezuela**. El repo contiene **tres piezas acopladas**:

1. **La página pública** — un sitio estático moderno (Vite + GSAP + Lenis) que muestra su
   trabajo: galería de obras por categorías, reels de vídeo, mejores casos, servicios,
   habilidades, about, contacto con QR de Instagram y **CV descargable en 3 idiomas**
   (es/en/pt). Vive en <https://diegot34.github.io/portafolio-diegotvisuals/>.
2. **El estudio local ("modo pro")** — un panel de edición en node (`npm run studio`,
   puerto 4317) que edita el contenido fuente con ffmpeg/ffprobe nativos, `npm test`,
   ZIP de respaldo y copias `.backups`. Solo en la máquina del dueño.
3. **El estudio serverless** — el mismo panel servido junto al sitio, que funciona **íntegro
   en el navegador** contra la API de GitHub (fotos/retrato/hero con canvas, vídeos con
   ffmpeg.wasm). Es **privado**: URL oculta `estudio-x7k2/` + portón con contraseña.

El contenido vive en **JSON** (`content/*.json`) — la fuente de verdad editable; el HTML del
sitio se genera en build con Vite y el estudio escribe esos JSON por dos caminos (node o GitHub API).

---

## 2. Datos rápidos

| Cosa | Valor |
|---|---|
| Repo | `DiegoT34/portafolio-diegotvisuals`, rama **master**, **público** |
| Sitio | <https://diegot34.github.io/portafolio-diegotvisuals/> |
| Estudio serverless | `…/portafolio-diegotvisuals/estudio-x7k2/` (contraseña `estudio2026`, en `estudio-x7k2/access.js`) |
| Hosting | **GitHub Pages** vía `.github/workflows/deploy.yml` (antes Netlify; se migró para eliminar créditos mensuales) |
| Stack | Vite 7, GSAP 3 (animaciones), Lenis (scroll suave), JS vanilla modular |
| Dev | jsqr, pngjs, qrcode (QR/validación) |
| Tests | **165** con `node --test` (sin framework) |
| Node | v24.24.0 portable en `I:\Apps\08-Runtimes\nodejs\app` |
| i18n | es / en / pt, con motor de "runas" (`data-i18n*`) y diccionarios en `content/i18n/` |
| Tipografía | Instrument Serif (display) + Inter (texto), vía Google Fonts |
| Tema | Oscuro `#0D0D0D`, acentos `#c7d7d9` (ver `css/base.css`) |

---

## 3. La página pública

- **Entrada**: `index.html` (raíz). Elegir idioma: `?lang=en|pt`, o `localStorage dgv-lang`;
  los textos traducibles llevan `data-i18n`, `data-i18n-html`, `data-i18n-attr`.
- **CSS** (`css/`): `base.css` (tokens/tema), `layout.css`, `sections.css`,
  `animations.css`, `responsive.css`.
- **JS** (`js/`): `main.js` (arranque) + `asset.js` (resuelve rutas contra el `base`) +
  `modules/`: `about, cases, contact, cursor, float-carousel, hero, language, lens,
  lightbox, marquee, nav, prefetch, reels, reveals, scroll, services, skills, work` +
  `data/` y `i18n/` (envoltorios de `content/` y motor de runas).
- **Assets** (`assets/` = `publicDir`): `img/` (works con variantes, hero-reveal, portrait,
  og-cover, qr-instagram.svg), `video/` (reels), `cv/` (PDFs), `favicon.svg`, `sw.js`
  (service worker).
- **Subpath**: el sitio vive bajo `/portafolio-diegotvisuals/` → `vite.config.js` fija
  `base: '/portafolio-diegotvisuals/'` y **toda URL runtime debe pasar por `js/asset.js`**
  (que además deduce el base desde `location` cuando corre fuera de Vite, p. ej. en el
  estudio serverless).
- **Secciones del sitio**: hero (retrato + reveal animado), trabajos (galería por categorías
  con lightbox), reels, mejores casos, servicios, habilidades, about, contacto (email,
  WhatsApp, QR Instagram) y CV (3 PDFs).

---

## 4. El contenido fuente (`content/`)

| Archivo | Qué contiene |
|---|---|
| `site.json` | email, WhatsApp, Instagram, URLs de CV (`cv/es,en,pt`), `portrait.version` |
| `works.json` | galería: categorías + ítems con `slug`, alts i18n |
| `services.json`, `reels.json`, `best-works.json`, `skills.json` | secciones del sitio |
| `manifest.json` | metadatos del contenido |
| `library.json` | biblioteca de fotos: `slug, file, w, h, widths, formats, size, sha256` |
| `i18n/{es,en,pt}.json` | diccionarios de traducción |
| `legacy/` | versiones históricas |
| `.backups/` | copias de seguridad (solo modo local) |
| `.trash/` | papelera: cada borrado mueve archivos aquí con `manifest.json` (restaurable) |

Originales de fotos de trabajo: `FOTOS PARA LA GALERIA DE IMAGENES/` (≈1,1 GB, versionados).

---

## 5. Los dos estudios

### 5.1 Modo local (node) — "pro"

- Arranque: `npm run studio` → `scripts/studio.mjs` levanta **Vite en middleware mode**
  (sirve el estudio desde la carpeta del panel) + `scripts/studio/server.mjs` en
  `127.0.0.1:4317` (fallback 4318/4319) con ~30 endpoints `/api/*` (content, upload,
  portrait, hero-reveal, qr, trash, backups, check, preflight, ai, github, preview, build…).
- Panel en `estudio-x7k2/` (misma UI que el serverless): paneles por sección, store con
  undo/redo, drafts, command palette, vista previa en iframe.
- Extras solo aquí: **ffmpeg/ffprobe nativos** (`tools/`, vía LFS), `npm test` desde la UI
  (Revisar), ZIP de respaldo `publish/portafolio-*.zip`, copias `.backups`, preview compilada.
- Lógica node en `scripts/studio/`: `server.mjs`, `content.mjs`, `media.mjs`, `library.mjs`,
  `ffmpeg.mjs`, `qr.mjs`, `ai.mjs`, `preflight.mjs`, `binaries.mjs`.
- `ABRIR ESTUDIO.bat` abre página (5173) + estudio (4317); `CERRAR ESTUDIO.bat` cierra;
  `CLOUDFLARE TEST.bat` abre un túnel rápido de Cloudflare — **siempre apunta al 5173**.

### 5.2 Modo serverless (navegador) — privado

- Se sirve junto al sitio: el workflow copia `estudio-x7k2/ js/ content/ scripts/` a `dist/`.
- **Fachada dual** (`estudio-x7k2/api.js`): `initBackend()` prueba `/api/content`; si responde
  JSON → modo local; si no → `backend-github.js` (API de GitHub).
- `estudio-x7k2/github.js`: cliente GitHub (Git Data: blobs/trees/commits/refs); PAT en
  `localStorage` (`dgv-gh-token`); `repoFromLocation()` detecta owner/repo desde la URL
  (proyecto Pages: `<owner>.github.io/<repo>/estudio-x7k2/`).
- `estudio-x7k2/media-browser.js`: canvas → WebP/AVIF (AVIF detectado en runtime, fallback
  WebP), **ffmpeg.wasm** (esm.sh + `@ffmpeg/core@0.12.10` de jsdelivr; ~30 MB la primera vez;
  si falla, commit sin comprimir ≤100 MB), QR con `qrcode@1.5.4` por CDN.
- En este modo **cada Guardar = commit = publica** (Actions reconstruye en ~2 min).
- **Privacidad**: carpeta con nombre irrebatible `estudio-x7k2` + portón de contraseña
  (`access.js`, flag `dgv-studio-open`) + `<meta name="robots" content="noindex">`.
  Es un portón para humanos, no una caja fuerte (el código es público).
- `site-url.js` (`siteUrl()`): resuelve `/img|video|cv` contra `../` desde la propia URL
  del estudio, para funcionar en ambos modos.

---

## 6. Pipeline de medios

- **Fotos**: originales → biblioteca (`library.json`) → variantes **480/1000/1600** en
  **avif + webp** (`assets/img/works/<slug>-<w>.<fmt>`). Codificación: ffmpeg nativo (local)
  o canvas (serverless). Duplicados detectados por `sha256`.
- **Hero reveal**: 1200×800 y 2000×1333 (avif+webp), con `?v=` en `index.html` para cache-bust.
- **Retrato**: `portrait-900.webp` / `portrait-1500.webp`.
- **Vídeos**: compresión H.264/WebP poster; en serverless ffmpeg.wasm; límite 100 MB
  (API de contenidos de GitHub).
- **CV**: PDFs por idioma en `assets/cv/` (nombres en `CV_NAMES`).
- **QR Instagram**: SVG generado (`scripts/make-qr.mjs` node; `renderInstagramQr` en navegador).
- **Binarios ffmpeg/ffprobe + DLLs** (`tools/`, hasta 117 MB) → **Git LFS** (`.gitattributes`);
  en clones nuevos: `git lfs pull`. Los hooks LFS fallan el push si `git-lfs` no está en PATH.

---

## 7. i18n y traducción

- Diccionarios `content/i18n/{es,en,pt}.json`; el sitio marca nodos con `data-i18n*` y los
  sustituye en runtime (motor de "runas"). `?lang=` y `localStorage dgv-lang`.
- El estudio traduce secciones con **DeepL** (`ai.mjs` node / `backend-github.js` navegador):
  clave en archivo (local) o `localStorage`; endpoints free (`:fx`) vs paid;
  `protectTokens/restoreTokens` protegen números, dominios y placeholders `{…}` y saltos de
  línea para que DeepL no los rompa; reglas extra en `scripts/studio/translation-rules.mjs`.

---

## 8. Build y deploy

- **Build**: `npm run build` (Vite, `base` subpath, `publicDir: assets`, inline ≤2 KB).
- **Workflow** (`.github/workflows/deploy.yml`, en push a master):
  1. `actions/checkout` → 2. `setup-node` 24 + caché npm → 3. `npm ci` →
  4. `npm run build` → 5. `cp -r estudio-x7k2 js content scripts dist/` (el estudio
  serverless se sirve **sin compilar**) → 6. `configure-pages` + `upload-pages-artifact` +
  `deploy-pages`. Tiempo típico: ~2 minutos.
- **Publicar desde el estudio**: modo local = **Subir** (commit+push; Actions publica);
  modo serverless = cada Guardar commitea y "Subir" solo comprueba el estado.

---

## 9. Tests

- `node --test` desde la raíz: **165 pruebas** en `tests/*.test.js` (content, i18n, runas,
  ops del estudio, state, preview, trash, backups, server, github, paths, publish, uploads…).
- `tests/smoke-github-backend.mjs`: humo end-to-end del backend GitHub (status, load,
  preflight, check, IA, deploy y **commit real** con `GITHUB_TOKEN`). Ojo: cada vez que
  commitea, el remoto avanza y el siguiente push necesita `git pull --rebase`.
- `tests/fixtures/` para datos de prueba.

---

## 10. Entorno de trabajo (SalsaNOW / GeForce NOW)

- Todo persiste en **`I:`**; sin administrador; shell = **pwsh** (nunca `powershell.exe`);
  peticiones web con `Invoke-WebRequest` / `Invoke-RestMethod` (nunca curl.exe).
- Runtimes **portables** registrados en `I:\Apps\_Registry\apps.json`:
  - node v24.24.0 → `I:\Apps\08-Runtimes\nodejs\app`
  - git → `I:\Apps\08-Runtimes\git\cmd`
  - git-lfs 3.8.1 → `I:\Apps\08-Runtimes\git-lfs`
- **PATH del shell de esta sesión no los incluye**; anteponer:
  `$env:PATH = "I:\Apps\08-Runtimes\nodejs\app;I:\Apps\08-Runtimes\git\cmd;I:\Apps\08-Runtimes\git-lfs;" + $env:PATH`
- Git: `credential.helper store` + `~/.git-credentials` (PAT actual del dueño).
  El PAT también está en la cabecera MCP de `~/.config/opencode/opencode.json`
  (el MCP lo lee al arrancar la app; tras rotarlo, reiniciar OpenCode).
- Avisos `LF will be replaced by CRLF` en los commits: inofensivos.

---

## 11. Convenciones

- **Commits**: `content: <sección> · <fecha>` al editar contenido; `media: …` al subir
  fotos/vídeos; `feat:/fix:/docs:` para código. Mensajes en español.
- **Comentarios y docs**: español. Código: JavaScript ESM con tipos JSDoc ligeros.
- **Estilo de código**: funciones pequeñas, helpers puros arriba, `import` por módulo,
  sin framework en el panel del estudio.
- **Nunca** escribir rutas absolutas `/img|video|cv` en runtime: pasar por `asset()` (sitio)
  o `siteUrl()` (estudio).
- **Borrados** → papelera `content/.trash/<id>/` con `manifest.json`, nunca `rm` seco.
- El estudio **no** forma parte del build de Vite (se copia tal cual en el workflow).

---

## 12. Docs específicos (leer según la tarea)

- `README.md` — visión general, estructura, producción.
- `docs/studio.md` — el estudio: ambos modos, endpoints, límites.
- `docs/deploy-github.md` — migración Netlify→GitHub, workflow, LFS.
- `docs/superpowers/specs/` — specs de diseño (p. ej. carrusel flotante, estudio local).

## 13. Trampas conocidas

- El push puede rechazarse porque un commit remoto (smoke test o estudio serverless) avanzó:
  `git pull --rebase origin master` y reintenta.
- ffmpeg.wasm solo funciona con CDN accesible y ~30 MB de descarga inicial.
- API de GitHub sin token: 60 peticiones/hora; con token: 5000/h. El estudio serverless
  lee por archivos servidos cuando no hay token.
- La contraseña del portón y el PAT viven fuera del repo (config/localStorage): el repo
  público no los expone.
- El navegador embebido de la app OpenCode puede no arrancar (descarga de Chromium
  corrupta); en ese caso verificar con node + HTTP.

## 14. Comandos rápidos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Página en 5173 (abre navegador; admite túnel Cloudflare) |
| `npm run studio` | Estudio local en 4317 |
| `npm test` | Las 165 pruebas (`node --test`) |
| `npm run build` / `npm run preview` | Compila `dist/` y lo sirve en 4173 |
| `npm run optimize` / `videos` / `qr` | Variantes de imágenes, compresión de vídeos, QR |
| `node tests/smoke-github-backend.mjs` | Humo end-to-end del backend GitHub |

## 15. Historia breve

1. Sitio original en **Netlify**; se migró a **GitHub Pages** (commits `b7ac0b2`, `fc85c46`)
   para eliminar créditos mensuales; `base` subpath + `js/asset.js` + workflow de Actions.
2. `tools/` pasa a **Git LFS**.
3. Se construye el **estudio serverless** (modo "cualquier navegador") con backend GitHub,
   fachada dual y smoke test end-to-end.
4. Se hace **privado** con URL oculta `estudio-x7k2/` + portón de contraseña.