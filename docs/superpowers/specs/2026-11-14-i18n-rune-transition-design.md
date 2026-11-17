# Selector de idioma trilingüe y transición de runas — Diseño

- Fecha: 2026-11-14
- Proyecto: DIEGOTVISUALS — portafolio one-page (Vite, HTML/CSS/JS vanilla)
- Estado: aprobado en conversación; pendiente de revisión del spec escrito

## 1. Objetivo

Añadir un selector de idioma en la cabecera con tres idiomas —español (ES), inglés (EN) y portugués de Brasil (PT)— y traducir completamente la página. Al cambiar de idioma, los textos visibles se transforman temporalmente en runas y se resuelven en el idioma seleccionado, con una animación de tipeo/descifrado.

### Éxito

- El visitante puede cambiar de idioma desde cualquier punto de la página, en escritorio y móvil.
- Todo el contenido visible, los textos accesibles (`aria-label`, `alt`), el título y las meta descripciones cambian al idioma activo.
- La elección se conserva en `localStorage` y se refleja en la URL (`?lang=en` / `?lang=pt`), de modo que un enlace compartido abre en el idioma correcto.
- El efecto de runas se ve en los textos visibles, respeta `prefers-reduced-motion` y no bloquea la interacción.
- Galería, reels, spotlight del retrato, glow dorado, servicios, CV y descargas siguen funcionando.

### Fuera de alcance

- Rutas estáticas por idioma (`/en/`, `/pt/`) y SEO prerenderizado. La página sigue siendo una SPA estática de un solo HTML.
- Traducción de URLs, correos, teléfonos, nombres propios, marcas de software o del nombre DIEGOTVISUALS.
- Traducción del mensaje `<noscript>` (la página requiere JS para i18n y para el resto de la experiencia).
- Detección automática por idioma del navegador: el idioma por defecto sin preferencia es español.

## 2. Experiencia de usuario

### 2.1 Botón de idioma

- Ubicación: cabecera, dentro de `.site-header__actions`, antes del botón “Hablemos”.
- Composición: icono de globo (SVG inline, `currentColor`), código del idioma activo (`ES`, `EN`, `PT`) y chevron.
- Estilo coherente con la navegación: mayúsculas, `0.72rem`, tracking amplio, sin fondo; hover con subrayado o borde suave.
- En móvil (`<= 900px`) permanece visible junto al botón de menú; “Hablemos” sigue oculto.
- El botón se oculta si JS no está disponible (la página ya depende de JS).

### 2.2 Desplegable

- Panel flotante oscuro (`--ink`) con blur, borde y sombra; legible sobre hero negro y secciones claras.
- Opciones: “Español”, “English”, “Português” (nombre en su propio idioma).
- El idioma activo muestra un punto/check y `aria-checked="true"`.
- Interacción:
  - Enter/Espacio abre el menú y enfoca la opción activa.
  - Flechas arriba/abajo mueven el foco; Home/End van a los extremos.
  - Enter/Espacio selecciona; Escape cierra y devuelve el foco al botón.
  - Clic fuera cierra.
  - Abrir el menú de idioma cierra el menú móvil si estuviera abierto y viceversa.
- Semántica: `button[aria-haspopup="menu"][aria-expanded]` + `div[role="menu"]` con `button[role="menuitemradio"]`.
- El botón actualiza `aria-label` según el idioma (“Cambiar idioma”, “Change language”, “Mudar idioma”).
- El código del botón (ES/EN/PT) se actualiza al instante, sin runas.

### 2.3 Estado inicial

- Prioridad: `?lang` válido → `localStorage` (`dgv-lang`) → `es`.
- Si el idioma inicial no es español, se evita el flash de español:
  - Un script inline en `<head>` valida y aplica `lang`, `data-lang` y la clase `i18n-pending` a `<html>`.
  - CSS oculta temporalmente los elementos con `[data-i18n]`, `[data-i18n-html]` o `[data-i18n-attr]` mientras `i18n-pending` esté activo.
  - El módulo i18n aplica las traducciones y retira la clase.
  - Un timeout inline de 2 s retira la clase como red de seguridad si el módulo falla.
- Sin JS, el HTML se sirve en español y no se aplica `i18n-pending`.

### 2.4 Cambio de idioma

- Al seleccionar un idioma:
  1. Se actualiza el idioma activo, `<html lang>`, `localStorage`, la URL y el botón.
  2. Se actualizan al instante título, meta, `aria-label`, `alt` y textos fuera del viewport.
  3. Los textos visibles ejecutan la transición de runas.
  4. Al terminar, la región `aria-live` anuncia el cambio en el idioma nuevo.
- Cambios rápidos: una nueva selección cancela la transición en curso y empieza de nuevo; no se encolan animaciones.
- La interacción con la página no se bloquea durante la animación.

## 3. Arquitectura i18n

### 3.1 Archivos nuevos

- `js/i18n/es.js`, `js/i18n/en.js`, `js/i18n/pt.js`: diccionarios anidados.
- `js/i18n/index.js`: estado, resolución de claves, registro de enlaces, aplicación inicial, cambio de idioma y `languagechange`.
- `js/i18n/rune.js`: motor de animación de runas.
- `js/modules/language.js`: botón, desplegable y teclado.

### 3.2 API del módulo i18n

```js
initI18n();                       // lee URL/localStorage, aplica idioma
getLanguage();                    // 'es' | 'en' | 'pt'
t(key, vars);                     // traduce y interpola {placeholders}
bindText(el, key, opts);          // registra textContent
bindHtml(el, key, opts);          // registra innerHTML
bindAttr(el, attr, key, opts);    // registra un atributo
applyTranslations({ animate });   // aplica todo el registro
setLanguage(lang, { animate });   // cambia idioma
onLanguageChange(cb);             // suscripción
```

- `t()` soporta rutas con puntos (`'work.filters.all'`), interpolación `{count}` y arrays.
- Si una clave no existe, se usa el español y se registra un warning en desarrollo.
- Los enlaces guardan su clave, tipo y, si aplica, el fallback español. Los enlaces se eliminan si el nodo sale del DOM (WeakRef o limpieza en `languagechange`).

### 3.3 Enlaces en HTML estático

- `data-i18n="clave"`: reemplaza `textContent`.
- `data-i18n-html="clave"`: reemplaza `innerHTML` para títulos con `<br>` y `<em>`.
- `data-i18n-attr="aria-label:clave; title:clave2"`: actualiza atributos.
- Los números decorativos (`01`, `02`, `◆`) quedan fuera de las claves y no se traducen.
- El botón de idioma y la región de estado usan `data-i18n-skip-rune` para no animarse.

### 3.4 Enlaces en contenido generado

- Las plantillas de `work.js`, `services.js`, `cases.js`, `skills.js`, `reels.js`, `contact.js`, `about.js` y `marquee.js` incluyen sus claves i18n.
- Ejemplos:
  - `data-i18n="services.items.video.title"` en el `<h3>`.
  - `data-i18n-attr="aria-label:work.openImage"` con interpolación de `alt`.
  - `data-i18n="works.categories.retrato"` en las etiquetas de filtro.
- Las claves de datos usan ids estables (slug de foto, id de servicio, id de caso, id de herramienta), no índices frágiles, salvo listas puramente ordenadas.
- `work.js` y `reels.js` conservan su estado (filtro, página, scroll, videos) y solo actualizan etiquetas.
- Los textos compuestos (contador de fotos, paginador, “Caso 01”, marquesinas, “Ver …”) se recalculan con `t()` en un listener de `languagechange` y se aplican sin runas si están fuera del viewport.

### 3.5 Cobertura de traducción

Se traducen al inglés y portugués de Brasil:

- `meta.title`, `meta.description`, `og:title`, `og:description`.
- Skip link, cabecera, nav de escritorio, menú móvil y pie del menú.
- Hero: roles, disponibilidad, título accesible, “MI/PORTAFOLIO”, scroll, ubicación.
- Sección Trabajo: eyebrow, título, lead, filtros y categorías, aria de paginador, nota de entrega, contador.
- Reels: eyebrow, título, lead, aria del carrusel y flechas, títulos/categorías de las 5 piezas, “Ver …”, aria del reproductor y cierre.
- Servicios: eyebrow, título, lead, los 5 servicios (título, short, descripción, tags, alts de medios), “Vista previa”, CTA.
- Mejores trabajos: eyebrow, título, lead, los 8 casos (título, categoría, cliente, descripción, tags), “Caso N”.
- Skills: eyebrow, título, lead, etiqueta IA, intro, “Además”, intro, niveles (Básico/Intermedio/Avanzado), áreas de herramientas, “Generación de imágenes”, soft skills, aria de medidores.
- Sobre mí: eyebrow, título, caption, alt de la foto, 4 párrafos, 3 estadísticas, 3 pilares.
- Contacto: eyebrow, título, etiqueta, nota, WhatsApp, “Descargar CV”, QR (alt, label, texto), labels de tarjetas, marquesina “Hablemos”.
- Footer: “Fotografía · Video · Diseño”, “Volver arriba”.
- Lightbox: aria del diálogo, cerrar, anterior/siguiente.
- Modal de video: aria del diálogo, cerrar, caption.
- Botón de idioma: aria, nombres de idiomas, estado “Idioma cambiado a …”.
- Alt de las 89 fotos de la galería, agrupadas por slug.

No se traducen: DIEGOTVISUALS, nombres de software, Instagram, WhatsApp, Gmail, correo, teléfono, URLs, “Valencia, Venezuela”, años y numeración decorativa.

### 3.6 Modelo de datos

Se separan datos estructurales y textos:

- `js/data/works.js`: `categories = [{ id }]`; `works = [{ slug, w, h, cat }]`. Los labels y alts viven en los diccionarios.
- `js/data/services.js`: `[{ number, id, media, rotate }]`; el contenido textual vive en `services.items.<id>`.
- `js/data/best-works.js`: `[{ slug, id, year }]`; el contenido en `best.items.<id>`.
- `js/data/skills.js`: `tools = [{ id, name, rank, areaKey }]`, `aiTools = [{ id, name?, nameKey?, rank }]`, `softSkills = [key]`; niveles y áreas en diccionarios.
- `js/data/videos.js`: `[{ id, src, poster }]`; títulos y categorías en `reels.items.<id>`.
- `js/data/site.js`: identidad, contacto, redes, stats (`{ id, value, suffix }`), CV por idioma. Se retiran `roles`, `about` y labels traducibles.
- `site.cv` pasa a `{ es, en, pt }`; `contact.js` elige según el idioma y actualiza `download` con el nombre del archivo.

### 3.7 Interpolación y plurales

- Interpolación simple `{name}`.
- Plurales con `Intl.PluralRules(lang)`:
  - ES: `1 fotografía` / `N fotografías`.
  - EN: `1 photograph` / `N photographs`.
  - PT: `1 fotografia` / `N fotografias`.
- Contador compuesto: `mostradas de total` cuando hay paginación; total solo cuando hay una página.

## 4. Transición de runas

### 4.1 Alfabeto

Elder Futhark Unicode:

```
ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ
```

- Solo letras y dígitos se convierten en runas.
- Espacios, saltos de línea, puntuación y signos se conservan.
- Se usa una pila de fuentes de respaldo para runas; si la cobertura es deficiente en la verificación visual, se añadirá un subset WOFF2 de Noto Sans Runic (OFL) de ~5-10 KB.

### 4.2 Secuencia

1. Se aplica la traducción nueva al DOM (texto o HTML).
2. Se seleccionan los elementos enlazados visibles en el viewport (margen 8 %); los demás ya tienen el texto final.
3. Cada elemento visible:
   - Guarda su altura actual y aplica `min-height` temporal.
   - Convierte cada nodo de texto a runas de la misma longitud que el texto final.
   - Espera ~100 ms.
   - Resuelve los caracteres de izquierda a derecha durante ~520 ms, con un desfase aleatorio de 0-80 ms por carácter para que no sea mecánico.
4. Escalonado entre elementos: 18 ms por elemento en orden DOM, máximo 280 ms.
5. Al terminar: se retira `min-height`, la clase de tinte y se anuncia el cambio.

### 4.3 Técnica

- Un solo `requestAnimationFrame` compartido, con actualización limitada a ~30 fps (33 ms).
- Se recorren los nodos de texto con `TreeWalker` (`NodeFilter.SHOW_TEXT`), preservando `<br>`, `<em>`, `<span>` y demás estructura.
- No se usan spans por carácter (evita miles de nodos y reflows).
- Los elementos con `data-i18n-skip-rune` no se animan.
- El texto de un elemento que entra en el viewport durante la animación se resuelve al instante.

### 4.4 Tinte monocromo

- Clase temporal `.is-runing` con `color: color-mix(in srgb, currentColor 62%, transparent)` y `!important` para cubrir títulos y texto atenuado durante la transición.
- El gris se deriva del color propio del texto: oscuro sobre fondos claros y claro sobre fondos oscuros. Nunca dorado.
- Los descendientes usan `color: inherit` para que el tinte no se acumule ni cambie de tono.
- Se retira al terminar; no se tocan estilos inline permanentes.
- El tinte es sutil y dura lo mismo que las runas.

### 4.5 Reduced motion y rendimiento

- `prefers-reduced-motion: reduce`: cambio instantáneo, sin runas ni tinte.
- `document.hidden`: si se cambia de idioma con la pestaña oculta, se aplica sin animación.
- La animación no se ejecuta en elementos fuera del viewport ni en atributos.
- Se cancela y finaliza limpiamente si el usuario cambia de idioma otra vez.
- No se animan los contadores numéricos de estadísticas (se actualizan al instante o se reaniman con su propio efecto).

### 4.6 Accesibilidad

- `<html lang>` se actualiza antes de la animación.
- Región `aria-live="polite"` visualmente oculta para anunciar “Idioma cambiado a English” / “Idioma alterado para português”.
- La animación no altera el orden de tabulación ni los `aria-label`.
- Los textos con runas no se anuncian repetidamente porque no están en una región viva; la región de estado solo se actualiza al final.
- El botón de idioma mantiene el foco y `aria-expanded` correcto.

## 5. Persistencia, URL y SEO

- Clave de almacenamiento: `dgv-lang`.
- URL: `?lang=en` o `?lang=pt`; español sin parámetro.
- `history.replaceState` conserva el hash y el resto de parámetros.
- Al cargar, `?lang` válido tiene prioridad sobre `localStorage`.
- `<html lang>` se actualiza en el script inline y en cada cambio.
- Título y meta se actualizan con los diccionarios:
  - `document.title`
  - `meta[name="description"]`
  - `meta[property="og:title"]`
  - `meta[property="og:description"]`
- No se añaden `hreflang` absolutos porque el dominio final no está confirmado; se puede añadir después.
- Los crawlers sin JS ven el HTML en español. Es una limitación aceptada de la arquitectura elegida.

## 6. CV trilingüe

- Se parte de `docs/cv-template.html` (una página A4, estilos inline).
- Se crean `docs/cv-template-en.html` y `docs/cv-template-pt.html` con el mismo diseño y contenido traducido.
- Se generan:
  - `assets/cv/CV-DIEGOTVISUALS-EN.pdf`
  - `assets/cv/CV-DIEGOTVISUALS-PT.pdf`
- El PDF español existente se conserva: `assets/cv/CV-DIEGOTVISUALS.pdf`.
- Generación con Chromium/Playwright, A4, `printBackground: true`, `preferCSSPageSize: true`, esperando `document.fonts.ready`.
- Verificación: 1 página, sin texto cortado, tipografías correctas y peso razonable.
- `site.cv` mapea idioma → ruta; el botón cambia texto, `href` y `download` al cambiar idioma.
- El CV español actual no se regenera salvo que la traducción revele un error de diseño que haya que corregir en la plantilla base.

## 7. Cambios por archivo

### Nuevos

- `js/i18n/index.js`
- `js/i18n/es.js`
- `js/i18n/en.js`
- `js/i18n/pt.js`
- `js/i18n/rune.js`
- `js/modules/language.js`
- `docs/cv-template-en.html`
- `docs/cv-template-pt.html`
- `assets/cv/CV-DIEGOTVISUALS-EN.pdf`
- `assets/cv/CV-DIEGOTVISUALS-PT.pdf`
- `docs/superpowers/specs/2026-11-14-i18n-rune-transition-design.md` (este documento)

### Modificados

- `index.html`: script inline de idioma, botón/desplegable, claves `data-i18n`, meta.
- `js/main.js`: inicializar i18n antes de los módulos; inicializar el selector.
- `js/data/works.js`, `services.js`, `best-works.js`, `skills.js`, `videos.js`, `site.js`.
- `js/modules/work.js`, `services.js`, `cases.js`, `skills.js`, `reels.js`, `about.js`, `contact.js`, `marquee.js`, `nav.js` (aria del menú), `lightbox.js` (aria), `prefetch.js` (sin cambios funcionales).
- `css/layout.css`: botón y desplegable.
- `css/responsive.css`: versión móvil del selector.
- `css/base.css` / `css/animations.css`: `--rune`, `.is-runing`, `i18n-pending`, estado `sr-only` si no existe.
- `docs/deploy-netlify.md`: peso actualizado tras los nuevos PDFs.

## 8. Verificación y criterios de aceptación

### Funcional

- [ ] El selector aparece en cabecera en escritorio (1440×900) y móvil (390×844).
- [ ] Abre/cierra con clic, Enter/Espacio, flechas y Escape; foco correcto.
- [ ] ES→EN, EN→PT, PT→ES actualizan TODO el contenido listado en 3.5.
- [ ] No queda texto en español en EN/PT salvo nombres propios, marcas y datos de contacto.
- [ ] El botón muestra el código correcto y el check en el desplegable.
- [ ] `?lang=en` y `?lang=pt` cargan directamente en ese idioma.
- [ ] `localStorage` persiste tras recargar; el español no añade `?lang`.
- [ ] La URL conserva el hash al cambiar de idioma.
- [ ] El CV descarga el PDF del idioma activo.
- [ ] Galería conserva filtro y página; los reels siguen reproduciendo; spotlight y glow intactos.
- [ ] El menú móvil y el selector no se solapan.

### Runas

- [ ] Durante el cambio, los textos visibles contienen caracteres del bloque Runic (`\u16A0-\u16FF`).
- [ ] El texto final coincide exactamente con el diccionario.
- [ ] El efecto se escalona y no dura más de ~1.2 s en total.
- [ ] Los textos fuera del viewport cambian al instante.
- [ ] `prefers-reduced-motion` no muestra runas.
- [ ] Un segundo cambio durante la animación no deja texto corrupto.
- [ ] No hay errores de consola ni saltos de layout graves.

### Accesibilidad y calidad

- [ ] `<html lang>` correcto en cada idioma.
- [ ] `aria-label`, `alt`, título y meta actualizados.
- [ ] Región `aria-live` anuncia el cambio una vez.
- [ ] Contraste y foco visibles en el selector.
- [ ] `npm run build` correcto.
- [ ] PDFs EN/PT existen, pesan razonablemente y tienen 1 página.
- [ ] Sin errores de consola en producción (`vite preview`).

### Visual

- [ ] Capturas ES/EN/PT en escritorio y móvil.
- [ ] El botón no rompe la cabecera ni el hero.
- [ ] El desplegable se ve sobre hero negro y sobre secciones claras.

## 9. Riesgos y mitigaciones

| Riesgo | Mitigación |
| --- | --- |
| Fuentes sin glifos rúnicos | Pila de fallback + verificación visual; subset WOFF2 si falla |
| Reflow durante runas | `min-height` temporal + animación corta + solo viewport |
| Coste de animar muchos textos | Un rAF, 30 fps, solo visibles, nodos de texto |
| Texto residual sin traducir | Lista de cobertura + barrido de claves + revisión visual |
| Estado de galería/reels | Enlaces en sitio; nunca re-render de medios |
| SEO en crawlers sin JS | Aceptado; se documenta y se puede resolver con rutas estáticas después |
| PDFs nuevos desactualizados | Plantillas en `docs/` y proceso de regeneración documentado |
| Caché del service worker | JS/CSS con hash de Vite; HTML y PDFs con nombres nuevos; refresco forzado al probar |

## 10. Decisiones cerradas

- Arquitectura A: registro i18n central con actualización en sitio.
- Efecto de runas en todo el texto visible; fuera de pantalla instantáneo.
- Persistencia en URL + `localStorage`.
- Portugués de Brasil.
- CV traducido a EN y PT, con PDFs separados.
- Español como idioma por defecto y fuente de verdad.
- Sin detección automática del navegador.
