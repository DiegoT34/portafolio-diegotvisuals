# Estudio DIEGOTVISUALS — Calidad de vida, escala y traducción asistida

- **Fecha:** 2026-11-17
- **Estado:** propuesto; amplía `docs/superpowers/specs/2026-11-16-studio-flujo-edicion-publicacion-design.md`
- **Ámbito:** estudio local (`studio/`, `scripts/studio/`, `content/`)
- **Entrega:** cinco subproyectos independientes, cada uno con spec propio dentro de este documento, plan y verificación; se implementan en orden

## 1. Contexto

Tras las fases 1–3 el estudio permite editar todo el contenido, traducir,
revisar, publicar con checklist y ver el progreso de subidas. Queda fricción en
el trabajo diario: con más de un centenar de fotos la cuadrícula es incómoda,
no hay búsqueda, el Deshacer no dice qué revierte, una recarga con cambios sin
guardar puede perder el trabajo y la vista previa no muestra dónde aparece lo
que se está editando. El usuario pidió añadir también traducción automática
con IA.

## 2. Decisiones aprobadas

- **Traducción IA:** proveedor **DeepL API**, con clave guardada en
  `%LOCALAPPDATA%\DiegotVisuals\studio-ai.json`, fuera del proyecto. La clave
  **nunca** se devuelve al navegador ni entra en el ZIP. Solo se llama a la API
  cuando el usuario pulsa un botón **Traducir con IA**, previa confirmación que
  indique cuántos textos se enviarán. No hay llamadas en carga, en guardado ni
  en tests. Si la clave `/v2/translate` es de pago, la confirmación lo advierte.
- **Descomposición:** cinco bloques independientes (A–E). Cada bloque produce
  software usable y testeable por sí mismo y tiene su propio plan.
- **Orden propuesto:** A → B → C → D → E. La IA va la última por depender de
  una clave externa y de una decisión de coste.
- **Se anula** la exclusión “traducción automática por IA” del spec anterior.
  El resto de exclusiones (CMS, analíticas, modo claro, editor de recorte,
  cambios en el diseño del sitio publicado, publicaciones reales en pruebas)
  siguen vigentes.
- Sin dependencias nuevas. Sin cambios en `js/`, `css/` ni `index.html` del
  sitio publicado, salvo el `?v=` del estudio.

## 3. Bloque A — Trabajo y biblioteca a escala

### A.1 Buscador y filtros en Trabajo

- Campo de búsqueda que filtre por `slug` y por alt ES/EN/PT sin acentos ni
  mayúsculas.
- Chips de filtro además de las categorías:
  - **Sin alt**: `i18n.es.worksAlts[slug]` vacío.
  - **Sin usar**: foto de la galería que no aparece en servicios ni casos.
  - **Duplicados**: slugs repetidos en `works.items`.
- Los filtros se combinan entre sí y con la categoría activa; se guardan en
  `ui-state.js` bajo `filters.work`.

### A.2 Vista de tabla en Trabajo

- Conmutador **Cuadrícula / Tabla** junto a los filtros, persistido en `ui`.
- Tabla con columnas `foto`, `categoría`, `alt`, `usos` y acciones; columnas
  ordenables por slug, categoría y alt.
- Edición rápida del alt ES directamente en la fila (input con el mismo
  debounce de los campos), sin abrir el diálogo.

### A.3 Miniaturas bajo demanda

- Al pasar el cursor por una tarjeta de la cuadrícula (y por una fila de la
  tabla) se muestra una vista ampliada de la imagen sin abrir el lightbox.
- Se reutilizan las variantes `-480` y `-1000` existentes; no se genera ningún
  archivo nuevo.

### A.4 Atajos contextuales en Trabajo

- `J` / `K`: foto siguiente / anterior.
- `Enter`: abrir el alt de la foto enfocada.
- `Supr`: quitar la foto enfocada con toast **Deshacer**.
- `1`…`9`: asignar la categoría correspondiente del desplegable de lote a la
  foto enfocada.
- Solo actúan cuando el foco no está en un input/textarea/select ni en un
  diálogo.

### A.5 Virtualización de listas largas

- El grid de Trabajo y el listado de Traducciones (con “solo pendientes”
  desactivado) renderizan solo los elementos visibles más un margen, mediante
  un contenedor con altura fija y un sensor de scroll. Sin librerías.
- La selección, el foco y los filtros siguen funcionando sobre la lista
  completa, no solo sobre el trozo renderizado.

### A.6 Mapa de usos en Biblioteca

- Cada uso clicable muestra una miniatura del contexto: retrato 480 del
  servicio/caso, y título ES. El destino y `.is-focused` se mantienen como hoy.

### A.7 Reemplazo con comparativa

- El diálogo de **Reemplazar foto** muestra antes/después (miniaturas) y la
  lista de usos que se van a mover, resaltados, antes de confirmar.
- El texto actual de confirmación se mantiene y amplía.

## 4. Bloque B — Seguridad y confianza

### B.1 Borrador recuperable

- Nueva clave `dgv-studio-draft-v1` en `localStorage` con
  `{ savedAt, changes }` (solo colecciones sucias).
- Se escribe con debounce de 5 s tras cada cambio; se actualiza al guardar y se
  borra tras un guardado correcto o al descartar.
- Al cargar, si hay borrador más reciente que el contenido guardado, aparece
  un aviso no bloqueante con **Recuperar borrador** y **Descartar**.
- Si `localStorage` falla, se usa memoria y el estudio sigue funcionando. El
  `beforeunload` actual se mantiene.

### B.2 Deshacer con nombre e historial

- Cada entrada del historial lleva una etiqueta: `Alt en lote`, `Quitar foto`,
  `Crear categoría`, etc. `store.update/updateMany` aceptan `label`.
- El toast dice **Deshacer: <acción>**.
- El botón **Deshacer** de la cabecera pasa a ser un grupo con historial de los
  últimos 10 pasos; pulsar un paso revierte hasta él de una vez.

### B.3 Validación temprana

- Los campos con problemas conocidos muestran un aviso suave sin bloquear: alt
  ES vacío, email/URL inválidos, número de tags distinto entre idiomas.
- La comprobación reutiliza las reglas de `validate.mjs`; no duplica toda la
  validación en el cliente.

### B.4 Preflight en segundo plano

- Tras cada guardado (y al arrancar) se calcula `POST /api/preflight` y la
  cabecera muestra **Listo para publicar**, **N avisos** o **M bloqueantes**.
- Al pulsar **Subir** se reutiliza ese resultado si no ha cambiado nada; si ha
  cambiado, se recalcula. El diálogo sigue siendo el de la fase 3.

### B.5 Reintentar subidas fallidas

- El mini panel de carga añade **Reintentar** por ítem fallido y **Limpiar**
  para vaciar la cola, sin recargar.
- La cola conserva la función `run` de cada ítem para poder repetirla;
  reintentar vuelve a enqueue con la misma etiqueta y tipo.

## 5. Bloque C — Orientación visual

### C.1 Panel Resumen

- Primer panel del estudio, sin edición. Métricas: fotos, alts pendientes,
  traducciones pendientes EN/PT, servicios, casos, reels, créditos Netlify y
  última subida.
- Cada métrica es un botón que abre el panel correspondiente. Los datos salen
  del store, `coverage()` y `netlifyStatus`.

### C.2 Badges de estado en la navegación

- Junto al punto de “sin guardar”, cada panel muestra `N` errores o `M` avisos
  del último **Revisar**/**preflight**.
- Al pulsar el badge se abre **Revisar** filtrado a ese panel.

### C.3 Resaltar campo ↔ vista previa

- Al enfocar un campo con ruta i18n conocida, `preview.js` hace scroll al
  elemento `[data-i18n="<ruta>"]` del iframe (mismo origen) y le aplica un
  resaltado temporal de 2,5 s.
- Si el iframe no ha cargado o el elemento no existe, no se lanza error.

### C.4 Modo enfoque

- El botón de vista previa pasa a tres estados: **normal**, **oculto** y
  **flotante** (iframe reducido abajo a la izquierda, editor a todo lo ancho).
- Se persiste en `localStorage` con la clave actual del estudio.

### C.5 Barras de progreso en Ajustes

- La tabla de cobertura añade una barra por idioma con traducidas/total y el
  porcentaje, manteniendo los números existentes.

### C.6 Copiar de ES global

- En los paneles con pestañas ES/EN/PT, botón **Copiar todo desde ES** que
  copia los textos de ese panel al idioma activo en un solo `update`.
- En Traducciones, **Copiar EN → PT** rellena desde EN los textos pendientes.

## 6. Bloque D — Publicación

### D.1 Historial de copias con comparación

- En **Ajustes → Copias**, botón **Comparar** por copia: muestra los archivos
  que contiene, cuáles difieren del contenido actual y tamaño/fecha.
- **Restaurar** sigue pidiendo confirmación; la comparación es solo
  informativa y no modifica el store ni el disco.

## 7. Bloque E — Traducción asistida por IA

### E.1 Configuración

- `scripts/studio/ai.mjs` gestiona `%LOCALAPPDATA%\DiegotVisuals\studio-ai.json`:
  `{ provider: 'deepl', key, connectedAt }`. La clave se guarda con permisos
  restringidos y nunca se devuelve al navegador.
- Endpoint: `https://api-free.deepl.com/v2/translate` para claves `:fx` y
  `https://api.deepl.com/v2/translate` para el resto. Sin librerías nuevas;
  `fetch` inyectable en tests.

### E.2 API

| Ruta | Método | Cuerpo | Respuesta |
| --- | --- | --- | --- |
| `/api/ai/status` | GET | — | `{ configured, provider, error }` sin clave |
| `/api/ai/connect` | POST | `{ key }` | `{ configured, provider }` |
| `/api/ai/disconnect` | POST | — | `{ configured: false }` |
| `/api/ai/translate` | POST | `{ texts: string[], target: 'EN'|'PT' }` | `{ translations: string[] }` |

- El servidor valida `texts` (máximo 100 cadenas, 4000 caracteres por cadena),
  traduce en un solo lote y preserva placeholders `{...}` y saltos de línea.
- Los errores de DeepL se devuelven con `error` claro; no cambian el store.

### E.3 UI

- En **Traducciones**: botones **Traducir pendientes (EN)** y **(PT)**, y un
  botón por fila **Traducir con IA**. Antes de llamar, diálogo de confirmación:
  proveedor, idioma, número de textos y aviso de coste si aplica.
- En los paneles con pestañas, botón **Traducir desde ES** junto a **Copiar
  todo desde ES**, con la misma confirmación.
- Los resultados se aplican con un solo `update('i18n')` y son deshechables con
  una sola entrada del historial.

## 8. Arquitectura y archivos

**Nuevos:** `studio/overview.js`, `studio/panels/overview.js`,
`studio/draft.js`, `studio/inline-validation.js`, `studio/table-view.js`,
`studio/hover-preview.js`, `studio/virtual-list.js`, `scripts/studio/ai.mjs`,
`tests/studio-draft.test.js`, `tests/studio-history.test.js`,
`tests/studio-virtual-list.test.js`, `tests/studio-ai.test.js`.

**Modificados:** `studio/state.js`, `studio/ui-state.js`, `studio/studio.js`,
`studio/api.js`, `studio/fields.js`, `studio/preview.js`, `studio/focus.js`,
`studio/upload-queue.js`, `studio/upload-panel.js`, `studio/studio.css`,
`studio/index.html`, `studio/panels/{work,library,translations,settings,home,services,best,reels,cv}.js`,
`scripts/studio/server.mjs`, `scripts/studio/preflight.mjs`,
`scripts/studio/netlify.mjs`, `docs/*`, README y ledger.

## 9. Criterios de aceptación por bloque

- **A:** búsqueda y chips combinables; tabla ordenable con alt editable; hover
  sin lightbox; J/K/Enter/Supr/1-9; listas virtualizadas sin perder selección;
  usos con miniatura; comparativa antes de reemplazar.
- **B:** borrador recuperable tras recargar; historial con nombres y salto;
  avisos en campos sin bloquear; estado de preflight en cabecera; reintentos de
  subida.
- **C:** Resumen con métricas y atajos; badges por panel; campo ↔ preview;
  tres estados de vista; barras de cobertura; copiar ES global y EN→PT.
- **D:** comparar copias antes de restaurar sin tocar nada.
- **E:** clave local jamás expuesta; confirmación antes de traducir; un lote
  deshacible; placeholders conservados; tests con `fetch` simulado.

## 10. Orden de entrega y reglas comunes

1. Bloque A, B, C, D, E.
2. Cada bloque: spec leído → plan propio → ejecución → verificación en
   navegador → entrada en el ledger.
3. Ningún bloque ejecuta deploy real, consume créditos de Netlify ni llama a
   DeepL durante pruebas.
4. Cada bloque sube el `?v=` del CSS del estudio.
5. La suite debe quedar verde en cada bloque; se añaden pruebas unitarias para
   toda lógica pura nueva.
