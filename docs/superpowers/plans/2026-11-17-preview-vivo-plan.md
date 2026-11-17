# Estudio — Vista previa con edición en vivo — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans`. Pasos con checkbox (`- [ ]`).

**Goal:** Que escribir en cualquier campo del estudio actualice el texto en la vista previa, haga scroll a esa zona y la resalte, sin tocar los archivos del sitio publicado.

**Architecture:** `preview.js` gana `applyText(path, value)` que parchea el DOM del iframe (mismo origen) y encola cambios si el frame está cargando. `fields.js` propaga `path` y `onLive` mediante `textField`/`titleField`; los paneles pasan `ctx.previewText`.

**Tech Stack:** Node.js 20.19+, módulos ES, `node:test`, HTML/CSS/JS sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-11-17-estudio-preview-vivo-progreso-git-design.md` (bloque A).

## Global Constraints

- Sin git aún en el proyecto; el registro es el ledger `docs/superpowers/plans/2026-11-15-studio-contenido-local-ledger.md`.
- Sin cambios en `js/`, `css/` ni `index.html` del sitio publicado.
- Sin deploy, sin push y sin gasto durante pruebas.
- Suite base **150/150**; cada tarea la deja en verde.
- Convención de ruta: la del sitio (`hero.rolesText`), sin prefijo `i18n.<lang>.`.
- CSS con caché-busting: este bloque usa `?v=20261117-10`.

## Review Focus

1. Campo sin elemento en la web (meta, alts dinámicos) → no debe lanzar error.
2. Texto con HTML (`work.titleHtml`) → debe actualizarse sin romper etiquetas.
3. Iframe recién recargado → los últimos valores se reaplican.
4. Escribir rápido → no se pierde el último carácter por la cola.
5. Campos de `site.*` (email, teléfono) → también se reflejan si hay nodo.

---

## Task 1: `applyText` en el controlador de preview

**Files:** `studio/preview.js`, `tests/studio-preview.test.js`

**Interfaces:**
- Consumes: `getFrame`, `onLoad` existentes.
- Produces: `applyText(path, value)`.

- [ ] **Step 1: Pruebas que fallan**

Amplía `fakeFrame` con `querySelector` que devuelva nodos falsos con
`textContent`, `innerHTML`, `style`, `setAttribute`, `getAttribute`,
`scrollIntoView` y `classList`. Añade:

```js
test('applyText actualiza nodos i18n, html y atributos', () => {
  const { frame } = fakeFrame();
  const controller = createPreviewController({ getFrame: () => frame });
  controller.applyText('hero.rolesText', 'Nuevo texto');
  controller.applyText('work.titleHtml', 'Nuevo <em>título</em>');
  controller.applyText('hero.portraitAlt', 'Nuevo alt');
  assert.equal(frame.contentDocument.nodes['[data-i18n="hero.rolesText"]'].textContent, 'Nuevo texto');
  assert.equal(frame.contentDocument.nodes['[data-i18n-html="work.titleHtml"]'].innerHTML, 'Nuevo <em>título</em>');
  assert.equal(frame.contentDocument.nodes['[data-i18n-attr="hero.portraitAlt"]'].getAttribute('alt'), 'Nuevo alt');
});

test('applyText no falla si no existe el nodo', () => {
  const { frame } = fakeFrame();
  const controller = createPreviewController({ getFrame: () => frame });
  assert.doesNotThrow(() => controller.applyText('meta.title', 'x'));
});
```

- [ ] **Step 2: Implementar**

Dentro de `createPreviewController`:

```js
  const pendingTexts = new Map();

  function tryApply(path, value) {
    const doc = getFrame()?.contentDocument;
    if (!doc || doc.readyState === 'loading') return false;
    const escaped = escapePath(path);
    const selectors = [
      `[data-i18n="${escaped}"]`,
      `[data-i18n-html="${escaped}"]`,
      `[data-i18n-attr*="${escaped}"]`,
    ];
    let applied = false;
    selectors.forEach((selector) => {
      doc.querySelectorAll(selector).forEach((element) => {
        if (element.dataset.i18nHtml !== undefined) {
          element.innerHTML = value;
        } else if (element.dataset.i18nAttr) {
          const attr = element.dataset.i18nAttr
            .split(';')
            .map((part) => part.trim().split(':'))
            .find(([, key]) => key === path)?.[0];
          if (attr) element.setAttribute(attr, value);
        } else {
          element.textContent = value;
        }
        applied = true;
      });
    });
    const target = doc.querySelector(`[data-i18n="${escaped}"]`);
    if (target) {
      target.scrollIntoView({ block: 'center', behavior: 'smooth' });
      target.style.outline = '2px solid #c7d7d9';
      target.style.outlineOffset = '2px';
      setTimeout(() => {
        target.style.outline = '';
        target.style.outlineOffset = '';
      }, 2500);
    }
    return applied;
  }

  function applyText(path, value) {
    pendingTexts.set(path, value);
    if (tryApply(path, value)) pendingTexts.delete(path);
  }
```

Simplifica `applyText` a: guardar en `pendingTexts`; si `tryApply` devuelve
`true`, borrar el path de la cola. En `onLoad()`, tras la sección pendiente,
itera `pendingTexts` y aplica cada par. Devuelve `applyText` en el `return`.

`escapePath` ya existe en el módulo.

- [ ] **Step 3: Verificar**

`npm test`.

## Task 2: Propagación desde los campos

**Files:** `studio/fields.js`, `studio/studio.js`, `studio/panels/translations.js`, `studio/panels/home.js`, `tests/studio-work-filters.test.js` (solo si hace falta)

- [ ] **Step 1: `textField` con `path` y `onLive`**

En `fields.js`, añade `path = ''` y `onLive = null` a la firma de `textField` y
de `titleField`. En el listener `input` (antes del debounce) llama
`if (path && onLive) onLive(path, input.value)`. En `titleField`, pasa la ruta
compuesta a cada línea: `${path}` con sufijo según corresponda (para títulos
con dos líneas usa la misma ruta; el sitio usa `data-i18n-html`).

- [ ] **Step 2: `ctx.previewText`**

En `studio.js`, añade al `ctx`: `previewText: (path, value) => previewController.applyText(path, value)`.

- [ ] **Step 3: Paneles**

En `translations.js`, pasa `path: row.path` y `onLive: ctx.previewText` al
`textField` de cada fila. En `home.js`, pasa `path: \`hero.${key}\``,
`nav.${key}`, `footer.${key}` a los campos correspondientes y `path: \`meta.${key}\``
a `seoField` (reenvía el parámetro desde `seoField`).

- [ ] **Step 4: Versión CSS**

No hay estilos nuevos (el resaltado se aplica inline). Sube el enlace de la
hoja en `studio/index.html` a `?v=20261117-10`.

- [ ] **Step 5: Verificar**

Navegador: abrir Traducciones, filtrar por `hero`, escribir en `hero.rolesText`
y comprobar que el iframe cambia el texto y hace scroll; lo mismo en Inicio con
un campo de contacto; recargar el iframe y comprobar que se reaplica el valor.

## Task 3: Cierre

- Documenta la edición en vivo en `docs/studio.md` y el ledger; ejecuta
  `npm test` y `npm run build`; verifica 13 paneles, sin overflow y consola limpia.
