# Publicar en GitHub (GitHub Pages)

El sitio es estático: se construye con Vite y el resultado queda en `dist/`.
Ese resultado lo publica **GitHub Actions** en **GitHub Pages**:

- Sitio: <https://diegot34.github.io/portafolio-diegotvisuals/>
- Repositorio: `DiegoT34/portafolio-diegotvisuals` (público, rama `master`)
- Flujo de compilación: [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml)

Como el sitio vive en una subruta (`/portafolio-diegotvisuals/`), `vite.config.js`
fija `base: '/portafolio-diegotvisuals/'` y las rutas de tiempo de ejecución
pasan por el helper `js/asset.js` (`import.meta.env.BASE_URL`).

## Publicar desde el estudio (Subir)

1. Abre el estudio (`ABRIR ESTUDIO.bat` o `npm run studio`).
2. Edita, guarda (**Ctrl+S**) y pulsa **Subir** en la cabecera.
3. El estudio abre **Antes de publicar** (bloqueantes, avisos e información).
   Confirma y el estudio:
   - construye `dist/` y un ZIP de respaldo en `publish/`,
   - hace `git add -A` + `git commit` + `git push origin master`.
4. **GitHub Actions** compila con Vite y publica en Pages (~2 minutos).
   El progreso se ve en la pestaña **Actions** del repositorio; el estudio
   enlaza a ahí desde **Ajustes → Publicación en GitHub**.

El botón **Subir** ya no tiene límite mensual: Actions y Pages son gratuitos
en repositorios públicos.

## Credenciales de git

El push necesita credenciales de GitHub en tu PC:

```powershell
# ~/.git-credentials (una línea, con tu Personal Access Token)
https://DiegoT34:ghp_tu_token@github.com
```

y el helper de almacenamiento activado:

```powershell
git config --global credential.helper store
```

El token vive solo en tu PC (fuera del proyecto), no se publica y no viaja al
navegador del estudio. Si se filtra, revócalo en GitHub y genera otro.

## Publicar desde la terminal

```bash
npm run build          # valida el sitio en dist/
git add -A
git commit -m "content: …"
git push origin master
```

Cada push a `master` dispara Actions, que reconstruye y publica. Si el push
incluye solo cambios de contenido, el sitio cambia en ~2 minutos.

## Qué hace el workflow de Actions

1. `actions/checkout` — descarga el código.
2. `actions/setup-node` con `node-version: 24` y caché de npm.
3. `npm ci` + `npm run build` — compila el sitio en `dist/`.
4. `cp -r estudio-x7k2 js content scripts dist/` — incluye el **estudio
   serverless** junto al sitio (se sirve sin compilar).
5. `actions/upload-pages-artifact` + `actions/deploy-pages` — publica `dist/`
   en GitHub Pages.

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

Peso de referencia: **≈72 MB / 582 archivos**. Puede variar si añades fotos,
reels o cambias el retrato.

## Archivos grandes con Git LFS

Las DLL de ffmpeg/ffprobe (`tools/*.dll`) superan o rozan el límite de 100 MB
de GitHub y se versionan con **Git LFS** (`.gitattributes`). Si clonas el repo
en una máquina nueva sin LFS, instala git-lfs y ejecuta `git lfs pull` para
bajar los binarios reales.

## Qué NO se sube

- `content/`: JSON editable, copias y papelera. **Sí** se sube: son la fuente
  de verdad del contenido (están versionados).
- `estudio-x7k2/`: panel del estudio (local y serverless), también versionado.
- `dist/` y `publish/`: artefactos de build; Actions recompila en cada push.
- `node_modules/`: Actions instala lo que necesita con `npm ci`.
- `FOTOS PARA LA GALERIA DE IMAGENES/`: originales de trabajo (versionados
  salvo `REEL 2.mp4`, que pesa demasiado).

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

## Actualizar contenido más adelante

1. Abre el estudio, edita y guarda.
2. Pulsa **Revisar**.
3. Pulsa **Subir** y confirma. Actions publica en ~2 minutos.

Los reels y el retrato suben su `?v=` al reemplazarse; las fotos nuevas usan un
slug nuevo. No reemplaces una foto conservando el mismo nombre: quita la entrada
y sube el archivo con otro nombre. Si vuelves a subir una foto eliminada con el
mismo nombre, fuerza recarga (Ctrl+F5). El service worker ya no cachea SVG, así
que el QR regenerado se ve al instante.

Si cambias el diseño o el JS, el push dispara el mismo flujo: Actions recompila
y publica. El HTML y el JS no se cachean de forma agresiva.