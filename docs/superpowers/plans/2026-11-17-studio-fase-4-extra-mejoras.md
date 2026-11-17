# Estudio — Mejoras extra: IA directa, protección de tokens y selector de categoría

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans`. Pasos con checkbox (`- [ ]`).

**Goal:** Añadir un botón que traduzca todo el i18n de ES a EN y PT de una vez, proteger slugs/nombres de imágenes y números para que DeepL no los altere, y sustituir el `prompt` de categoría en Biblioteca por un selector real.

**Architecture:** `scripts/studio/ai.mjs` gana `protectTokens`/`restoreTokens` y un modo `translateAll`. El panel Traducciones ofrece un botón **Traducir todo (EN + PT)**. `library.js` usa un `<dialog>` con `<select>` de categorías.

**Tech Stack:** Node.js 20.19+, módulos ES, `node:test`, HTML/CSS/JS sin dependencias nuevas.

**Global Constraints**

- Sin git; registro en el ledger `docs/superpowers/plans/2026-11-15-studio-contenido-local-ledger.md`.
- Sin deploy, sin publicar, sin llamadas reales a DeepL ni gasto en pruebas.
- Suite base **146/146**; cada tarea la deja en verde.
- DeepL sigue bajo demanda y con confirmación; la única diferencia es que el botón nuevo cubre todo el contenido.
- Slugs, nombres de archivo y números se protegen con marcadores y se restauran exactamente.
- CSS a `?v=20261117-9`.

## Review Focus

1. Un slug o número traducido por DeepL debe volver a su forma original.
2. Los placeholders `{...}` y saltos de línea siguen conservados.
3. “Traducir todo” aplica EN y PT en un solo `update` por idioma y se deshace por separado.
4. El selector de categoría solo acepta ids existentes y permite crear una nueva desde el mismo diálogo.

---

## Task 1: Protección de tokens en `ai.mjs`

**Files:** `scripts/studio/ai.mjs`, `tests/studio-ai.test.js`

- [ ] **Step 1: Prueba que falla**

```js
test('protectTokens conserva slugs y números aunque DeepL los altere', async () => {
  const file = join(await mkdtemp(join(tmpdir(), 'dgv-ai-')), 'ai.json');
  await connectAi({ key: 'abc:fx', file });
  const original = 'La foto mg-0004 del 2024 tiene 1200 px y {count}';
  const result = await translateTexts({
    texts: [original],
    target: 'EN',
    file,
    fetchImpl: async (_url, options) => ({
      ok: true,
      status: 200,
      json: async () => ({
        translations: [
          JSON.parse(options.body).text[0]
            .replace(/\{COUNT\}/g, '{COUNT}')
            .replace(/\d+/g, '99'),
        ],
      }),
    }),
  });
  assert.match(result.translations[0], /mg-0004/);
  assert.match(result.translations[0], /2024/);
  assert.match(result.translations[0], /1200/);
  assert.match(result.translations[0], /\{count\}/i);
});
```

- [ ] **Step 2: Implementar**

En `translateTexts`, antes de enviar a DeepL:
- Extrae del texto original los tokens que no deben traducirse: slugs/nombres de archivo (`[a-z0-9][a-z0-9._-]*`, con al menos una letra y un guion, punto o dígito), números sueltos (`\d+(?:[.,]\d+)*`) y placeholders `{...}`.
- Sustituye cada uno por `⟦DG0⟧`, `⟦DG1⟧`, … guardando el original en un array.
- Envía los textos protegidos a DeepL.
- Tras recibir la respuesta, restaura cada marcador por su valor original (comparando placeholders sin distinción de mayúsculas).
- Comprueba que el número de `\n` se conserva; si no, lanza un error y no aplica nada.

- [ ] **Step 3: Verificar**

`npm test` en verde (146→147).

## Task 2: Traducir todo EN + PT

**Files:** `scripts/studio/ai.mjs`, `studio/translations-data.js`, `studio/panels/translations.js`, `tests/studio-ai.test.js`

- [ ] **Step 1: Función `collectAllTexts`**

En `translations-data.js`: `collectAllTexts(i18n)` devuelve `paths` (todas las hojas string de `i18n.es` excepto `a11y`) y `texts` en el mismo orden. Prueba unitaria: incluye `hero.rolesText` y `worksAlts.mg-0004`, excluye `a11y.skip`.

- [ ] **Step 2: Botón en Traducciones**

Añade **Traducir todo (EN + PT)**. Flujo:
1. Recoge paths/textos con `collectAllTexts`.
2. Diálogo de confirmación con proveedor, 2 idiomas, número de textos y aviso de coste; **Cancelar** cierra (usa `translateWithConfirm` dos veces o un diálogo propio con el mismo patrón).
3. Llama a `api.aiTranslate(texts,'EN')` y `api.aiTranslate(texts,'PT')`.
4. Aplica `ctx.store.update('i18n', ..., {label:'Traducir todo EN'})` y otro para PT, con toast y Deshacer.
5. Si falla cualquiera, no aplica nada.

- [ ] **Step 3: Verificar**

Navegador con DeepL simulado: un clic produce dos llamadas (EN y PT), dos entradas en el historial y estado **Limpio** tras deshacer ambas. Sin gasto real.

## Task 3: Selector de categoría en Biblioteca

**Files:** `studio/panels/library.js`, `studio/studio.css`, `tests/studio-ops.test.js`

- [ ] **Step 1: Diálogo en vez de `prompt`**

Sustituye en `library.js` el `prompt('Categoría para …')` por un `<dialog>` con `<select id="library-cat">` cargado con `state.works.categories` (etiquetas desde `i18n.es.work.categories`), más la opción **+ Nueva categoría…**. Al elegir esa opción, muestra el input de nombre y crea la categoría con `addCategory` en un `updateMany` separado, antes de añadir la foto. **Añadir a galería** queda deshabilitado hasta elegir una categoría válida.

- [ ] **Step 2: Verificar**

Navegador: pulsar **Añadir a galería** abre el selector con las 9 categorías; elegir `retrato` añade la foto; elegir “+ Nueva categoría…” y escribir `Moda` crea `moda` y añade la foto; Cancelar no cambia nada. Sin guardar.

## Task 4: Minores restantes

- **A:** limpiar `#work-hover` al desmontar; reaplicar `.is-cursor` al renderizar; reiniciar scroll al cambiar de vista; “Seleccionar todo” usa `visibleItems()`; miniatura del uso de servicio usa `image.slug` cuando coincide.
- **B:** etiquetas en `removeService`/`removeCase`/traducciones; usar `validateField` en `contact.js`; borrador `isNewer` contra la fecha de guardado.
- **C:** limpiar `pendingHighlight` si el frame está listo; **Copiar EN → PT** salta valores vacíos; título del botón de vista en español; ancho de nav flotante a 170 px en ≤820.
- **E:** verificar saltos de línea (ya incluido en Task 1).

Verificación final: `npm test` y `npm run build`, 13 paneles, sin overflow, consola limpia, estado **Limpio**, sin deploy ni gasto.
