# Panel de administración de contenido — Análisis y recomendación

Estado: propuesta. No hay backend implementado todavía.

## 1. Situación actual

El portafolio es un sitio **estático** construido con Vite, HTML, CSS y
JavaScript. Todo el contenido vive en código:

| Archivo | Contenido |
| --- | --- |
| `js/data/works.js` | 89 fotos: slug, dimensiones, categoría, texto alternativo |
| `js/data/best-works.js` | 8 casos destacados con títulos, clientes y descripciones |
| `js/data/services.js` | 5 servicios, textos, etiquetas y media de vista previa |
| `js/data/videos.js` | 5 piezas verticales (video + póster) |
| `js/data/skills.js` | 7 herramientas, 5 herramientas de IA y habilidades blandas |
| `js/data/site.js` | Nombre, ciudad, contacto, redes, CV, textos de "Sobre mí" y cifras |

Las imágenes viven en `assets/img/works/` en tres anchos (480, 1000 y 1600)
y dos formatos (AVIF y WebP). Se generan con `scripts/optimize-images.mjs`
(ffmpeg), se sirven desde un CDN y se cachean con un service worker.
Los videos se comprimen con `scripts/compress-videos.mjs`.

**Limitación principal:** cualquier cambio de foto, orden, texto o video exige
editar código y ejecutar scripts. No existe autenticación, ni panel, ni
borradores, ni historial de cambios.

## 2. Qué debe permitir el panel

- Iniciar sesión un único administrador (el dueño), de forma segura.
- Subir, reemplazar, recortar y eliminar imágenes.
- Subir y reemplazar videos verticales, con póster.
- Crear, editar, mover y reordenar elementos.
- Cambiar textos, categorías, textos alternativos, cliente, año y etiquetas.
- Elegir qué fotos forman los 8 casos destacados.
- Editar servicios, herramientas, "Sobre mí", contacto, CV y QR.
- Previsualizar antes de publicar; publicar o dejar en borrador.
- Ver el sitio actualizado sin tocar código.
- Mantener el rendimiento: derivados optimizados, CDN y caché.
- Poder hacerlo desde el teléfono.
- Coste bajo y copias de seguridad.

## 3. Opciones evaluadas

### A. CMS basado en Git (Decap, Sveltia, TinaCMS)

**Ventajas:** sin servidor, gratis, historial de Git, despliegue automático.

**Desventajas:** los archivos pesados viven en el repositorio; generar los
derivados AVIF/WebP requiere un paso de build (GitHub Actions); la experiencia
de subir y recortar 89 fotos es limitada; cada publicación implica un build.
Poco adecuado para un portafolio con cientos de MB de media.

### B. CMS headless SaaS (Sanity, Contentful, Storyblok)

**Ventajas:** panel listo, CDN de media, transformaciones de imagen, buen
editor, roles.

**Desventajas:** cuotas y costes según uso; dependencia del proveedor; la
personalización del panel requiere su Studio (React). Sanity es la opción más
flexible del grupo.

### C. BaaS + panel propio (Supabase / Firebase)

**Ventajas:** Postgres, autenticación, Storage, RLS, funciones edge, plan
gratuito generoso. El panel se adapta exactamente a este sitio.

**Desventajas:** hay que construir el panel y el pipeline de derivados.
Generar AVIF/WebP en el servidor requiere una función con `sharp`/`wasm-vips`
o codificar en el navegador. Más trabajo inicial.

### D. CMS autoalojado con panel listo (Payload 3, Directus, Strapi)

**Ventajas:** panel de administración completo y probado; autenticación,
roles, borradores, historial; relaciones y ordenación; API REST/GraphQL;
procesamiento de imágenes con `sharp`; extensiones y hooks. Payload 3 corre
sobre Next.js y se integra bien con Vercel/Neon/R2; Directus se despliega con
Docker y es muy directo para un editor no técnico.
 
**Desventajas:** requiere hospedar un servidor/Next.js y una base de datos
(Neon/Postgres) y almacenamiento (R2/S3). Más infraestructura que un sitio
estático puro, pero con planes gratuitos suficientes para este volumen.

### E. Backend propio (Node/Express + Prisma + S3)

**Ventajas:** control total.

**Desventajas:** es el mayor coste de desarrollo y mantenimiento; no aporta
ventajas frente a Payload/Directus para este caso.

## 4. Recomendación

**Payload CMS 3 + Postgres (Neon o Supabase) + almacenamiento R2/S3 + el sitio
Vite actual consumiendo la API.**

Es la mejor relación entre panel listo, control del contenido y rendimiento:

- Panel de administración moderno y usable desde el teléfono.
- Autenticación, borradores, publicación y roles sin escribir un CRUD.
- Procesamiento de imágenes con `sharp`: genera los tamaños 480/1000/1600 y
  puede exportar WebP/AVIF automáticamente al subir.
- Campos de relación y ordenación para mover fotos entre secciones.
- API REST/GraphQL; el sitio puede leer un JSON de contenido.
- Se puede hospedar en Vercel (plan gratuito) + Neon (gratis) + Cloudflare R2
  (10 GB gratis), con un coste inicial de 0 € y unos pocos euros al crecer.

**Alternativa si se prefiere no mantener un servidor Next.js:** Directus
autoalojado (Docker) en un VPS pequeño, con Postgres y R2. Panel aún más
"listo para usar", pero requiere administrar el servidor.

**Alternativa si se quiere evitar cualquier servidor:** Supabase + panel propio
en React. Más código inicial, pero sin servidor que mantener.

## 5. Arquitectura propuesta (Payload)

```
Navegador
  └─ Sitio Vite estático (Cloudflare Pages / Vercel)
       ├─ GET /api/content  (JSON público, cacheado)
       └─ media (R2 + CDN, tamaños generados por Payload)

Admin (Payload 3 / Next.js en Vercel)
  ├─ Auth (usuario único, 2FA opcional)
  ├─ Postgres (Neon): works, bestWorks, services, reels, skills, site
  ├─ R2/S3: originales + derivados 480/1000/1600 (WebP/AVIF)
  └─ Hooks: generar póster de video, invalidar CDN, webhook de rebuild
```

### Flujo de publicación

1. El administrador sube una foto o un video desde el panel.
2. Payload valida tipo/tamaño y genera los derivados y el póster.
3. Se guarda el registro con categoría, alt, orden y estado.
4. Al publicar, un hook llama al webhook del sitio para reconstruir (o el sitio
   lee la API en tiempo de ejecución con una caché corta).
5. El CDN y el service worker sirven la versión nueva; las URLs de media
   cambian de versión para invalidar la caché.

## 6. Modelo de datos

| Colección | Campos principales |
| --- | --- |
| `works` | imagen, slug, alt, categoría, dimensiones, orden, destacada, estado |
| `bestWorks` | relación a `works` o imagen propia, título, categoría, cliente, año, descripción, etiquetas, orden |
| `services` | número, título, título corto, descripción, etiquetas, media (imágenes/videos), intervalo de rotación, orden |
| `reels` | video vertical, póster, título, categoría, orden |
| `skills` | nombre, área, nivel (Básico/Intermedio/Avanzado), grupo (herramienta/IA), orden |
| `site` (global) | nombre, ciudad, correo, teléfono, WhatsApp, Instagram, CV, QR, textos de Sobre mí, cifras, pilares |

Las relaciones y los campos de orden permiten mover una foto de "Mi trabajo" a
"Mejores trabajos" o cambiar su posición sin tocar código.

## 7. Experiencia del panel

- **Inicio:** contadores (fotos, casos, videos), últimas ediciones y accesos
  rápidos.
- **Mi trabajo:** vista de cuadrícula con miniaturas; arrastrar para ordenar;
  edición en un panel lateral; subir/reemplazar; recortar; alt; categoría;
  activar/desactivar; borrar con confirmación y protección si está en uso.
- **Mejores trabajos:** elegir 8 obras, ordenarlas y editar sus textos.
- **Servicios:** editar textos y la media de cada servicio; elegir imágenes o
  videos y su intervalo de rotación.
- **Reels:** subir los 5 verticales, generar póster, ordenar.
- **Herramientas:** tabla con nivel Básico/Intermedio/Avanzado y grupo IA.
- **Sitio:** contacto, redes, CV, QR, Sobre mí y cifras.
- **Publicar:** borrador/publicado, previsualización y botón "Publicar".
- **Media:** biblioteca con búsqueda, uso y borrado protegido.

## 8. Seguridad y operación

- Un solo usuario administrador; contraseña fuerte y 2FA si el proveedor lo
  permite.
- RLS/acceso por rol; el JSON público solo expone contenido publicado.
- Validación de MIME, tamaño máximo y dimensiones; nunca ejecutar archivos
  subidos.
- URLs firmadas para subidas; el sitio público solo lee.
- Copias: backups automáticos de Postgres (Neon) y versionado de R2.
- Historial de versiones de Payload para revertir cambios.
- CORS limitado al dominio del portafolio.
- Límite de intentos de login y registro de actividad.

## 9. Medios y rendimiento

- Originales en R2; derivados 480/1000/1600 en WebP y AVIF.
- Las tarjetas usan `srcset` y el visor los 1600; el service worker cachea.
- El panel debe rechazar imágenes de más de ~25 MB y recomprimir; los videos
  se comprimen a 540×960 H.264 sin audio (como los actuales) y se genera el
  póster.
- Al reemplazar una imagen se conserva el slug y se sube la versión (`?v=`),
  invalidando CDN y service worker.
- Los videos pueden procesarse con un pequeño worker de ffmpeg o subirse ya
  comprimidos; para 5 piezas es suficiente con un hook de conversión.

## 10. Plan de implementación

1. **Definición y esquema** (1–2 días): colecciones, campos, permisos, flujo.
2. **Infraestructura** (2–3 días): Payload + Next, Neon, R2, dominio, auth.
3. **Contenido inicial** (2 días): importar las 89 fotos, 8 casos, servicios,
   reels, skills y datos del sitio.
4. **Panel y experiencia** (3–4 días): cuadrícula, drag & drop, relaciones,
   subida/recorte, borradores, previsualización.
5. **Integración con el sitio** (2–3 días): cliente de contenido, fallback
   local, webhook de publicación, caché/SW.
6. **Medios y videos** (2 días): derivados, pósteres, compresión, migración.
7. **QA y despliegue** (2 días): móvil, accesibilidad, copias, documentación.

Total estimado: **2 semanas** de trabajo efectivo, con entregas parciales.

## 11. Decisiones pendientes

1. **Proveedor**: Payload (recomendado), Directus o Supabase + panel propio.
2. **Dominio y hosting**: Vercel/Cloudflare Pages + Neon + R2.
3. **Video**: subir ya comprimido (rápido) o convertir en el panel (más
   automatizado).
4. **Publicación**: rebuild estático al publicar (mejor SEO) o lectura de la
   API en tiempo de ejecución (inmediata, sin rebuild).

## 12. Recomendación final

Para este portafolio, con un único administrador, 89 fotos y 5 videos, la
opción con mejor equilibrio es **Payload 3 + Neon + R2**, manteniendo el sitio
Vite estático y consumiendo un JSON de contenido. Da un panel profesional sin
desarrollar un CRUD desde cero, procesa las imágenes a los tamaños que ya usa
el sitio y permite publicar, ordenar y mover contenido sin tocar archivos.

Si se prefiere no administrar Next.js, la segunda opción es **Directus** en un
VPS pequeño. Si se prefiere no administrar ningún servidor, **Supabase + panel
propio** es la tercera.
