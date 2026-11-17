# Selector de idioma trilingüe y transición de runas — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Añadir un selector ES/EN/PT-BR en la cabecera, traducir toda la página, animar los textos visibles con runas al cambiar de idioma y publicar CV en los tres idiomas.

**Architecture:** Registro i18n central (`js/i18n/`) que actualiza nodos existentes sin re-renderizar secciones. El HTML estático usa `data-i18n`, `data-i18n-html` y `data-i18n-attr`; el contenido generado se registra con `bindText`/`bindAttr`. El motor de runas (`js/i18n/rune.js`) envuelve los nodos de texto visibles, los convierte a Elder Futhark y los resuelve de izquierda a derecha con un único `requestAnimationFrame`.

**Tech Stack:** Vite 7, JavaScript vanilla ES modules, CSS, Node 24 (`node --test`), Chrome/Edge headless para PDFs, Playwright MCP para verificación visual.

**Spec:** `docs/superpowers/specs/2026-11-14-i18n-rune-transition-design.md`

## Global Constraints

- El proyecto **no es un repositorio git**. No hay pasos de `git commit`; cada tarea termina con `npm test`, `npm run build` (cuando aplique) y un checkpoint funcional. No ejecutar `git init` salvo petición expresa.
- No añadir dependencias de runtime. Las pruebas usan `node:test`; los PDFs se generan con Chrome o Edge ya instalados.
- El español es la fuente de verdad. EN y PT-BR deben tener exactamente la misma forma de claves que ES; las pruebas lo verifican.
- No re-renderizar la galería, los reels, los medios de servicios ni el hero al cambiar de idioma. Solo se actualizan textos y atributos.
- `initI18n()` debe ejecutarse antes que cualquier módulo que llame a `t()`.
- Todo texto visible, `aria-label`, `alt`, `<title>` y meta description/OG debe cambiar de idioma. Quedan fuera nombres propios, marcas, correo, teléfono, URLs y “Valencia, Venezuela”.
- Prioridad de idioma al cargar: `?lang=` válido → `localStorage` (`dgv-lang`) → `es`. El español no lleva parámetro en la URL.
- `prefers-reduced-motion: reduce` y `document.hidden` desactivan las runas por completo.
- Los textos fuera del viewport, los atributos y el `<noscript>` cambian al instante; no se animan.
- El efecto debe cancelarse limpiamente si se cambia de idioma otra vez o si el hero sigue en su intro.
- Mantener el comportamiento Netlify-ready: `npm run build`, `dist/` y PDFs en `dist/cv/`.
- No modificar el comportamiento verificado del hero (spotlight, glow, máscaras, intro) salvo el handshake `is-hero-intro` descrito en la Tarea 15.

## Review Focus

Estos son los cinco fallos más probables que el spec implica y que hay que fijar con pruebas en las tareas correspondientes:

1. **Cambio rápido de idioma a mitad de runas o de la intro del hero** → no debe quedar texto corrupto, tinte dorado pegado ni una animación vieja sobrescribiendo el idioma nuevo. Prueba en Tarea 15 y Tarea 17.
2. **Carga directa con `?lang=en` y `localStorage` en `pt`** → debe ganar la URL, sin flash de español ni textos ocultos para siempre. Prueba en Tarea 4 y Tarea 17.
3. **Cambiar idioma con la galería filtrada o paginada** → el filtro, la página y el orden deben conservarse; el contador debe usar el plural correcto. Prueba en Tarea 7 y Tarea 17.
4. **Cambiar idioma mientras un reel se reproduce** → el video no debe recargarse ni pausarse; el título, la categoría, el `aria-label` y el caption del modal deben actualizarse. Prueba en Tarea 11 y Tarea 17.
5. **Abrir el selector de idioma y el menú móvil a la vez, o usar solo teclado** → no deben solaparse; Escape cierra y devuelve el foco; el foco no queda atrapado en un menú invisible. Prueba en Tarea 5 y Tarea 17.

---

### Task 1: Núcleo puro de i18n

**Files:**
- Create: `js/i18n/core.js`
- Create: `tests/i18n-core.test.js`
- Modify: `package.json` (script `test`)

**Interfaces:**
- Consumes: nada.
- Produces: `LANGUAGES` (`['es','en','pt']`), `getByPath(source, path)`, `interpolate(template, vars)`, `pluralForm(value, lang, vars)`, `translate(dictionaries, lang, key, vars)`, `pickLanguage(...candidates)`.

- [ ] **Step 1: Escribe la prueba que falla**

Crea `tests/i18n-core.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LANGUAGES,
  getByPath,
  interpolate,
  pluralForm,
  translate,
  pickLanguage,
} from '../js/i18n/core.js';

const dictionaries = {
  es: {
    greeting: 'Hola',
    nested: { deep: 'Valor' },
    photos: { one: '1 foto', other: '{count} fotos' },
    partial: { one: '{shown} de 1 foto', other: '{shown} de {count} fotos' },
  },
  en: {
    greeting: 'Hello',
    nested: { deep: 'Value' },
    photos: { one: '1 photo', other: '{count} photos' },
    partial: { one: '{shown} of 1 photo', other: '{shown} of {count} photos' },
  },
  pt: {
    greeting: 'Olá',
    nested: { deep: 'Valor' },
    photos: { one: '1 foto', other: '{count} fotos' },
    partial: { one: '{shown} de 1 foto', other: '{shown} de {count} fotos' },
  },
};

test('LANGUAGES contiene los tres idiomas en orden estable', () => {
  assert.deepEqual(LANGUAGES, ['es', 'en', 'pt']);
});

test('getByPath resuelve rutas anidadas y devuelve undefined si falta', () => {
  assert.equal(getByPath(dictionaries.es, 'nested.deep'), 'Valor');
  assert.equal(getByPath(dictionaries.es, 'nested.missing'), undefined);
  assert.equal(getByPath(null, 'a.b'), undefined);
});

test('interpolate reemplaza variables y conserva las que faltan', () => {
  assert.equal(interpolate('Hola {name}', { name: 'Diego' }), 'Hola Diego');
  assert.equal(interpolate('Hola {name}', {}), 'Hola {name}');
  assert.equal(interpolate('{a} + {b}', { a: 1, b: 2 }), '1 + 2');
});

test('pluralForm usa Intl.PluralRules por idioma', () => {
  assert.equal(pluralForm(dictionaries.es.photos, 'es', { count: 1 }), '1 foto');
  assert.equal(pluralForm(dictionaries.es.photos, 'es', { count: 4 }), '{count} fotos');
  assert.equal(pluralForm(dictionaries.en.photos, 'en', { count: 1 }), '1 photo');
  assert.equal(pluralForm(dictionaries.pt.photos, 'pt', { count: 0 }), '{count} fotos');
});

test('translate interpola, pluraliza y cae al español', () => {
  assert.equal(translate(dictionaries, 'en', 'greeting'), 'Hello');
  assert.equal(translate(dictionaries, 'en', 'photos', { count: 3 }), '3 photos');
  assert.equal(
    translate(dictionaries, 'en', 'partial', { shown: 10, count: 89 }),
    '10 of 89 photos'
  );
  assert.equal(translate(dictionaries, 'en', 'nested.deep'), 'Value');
  assert.equal(translate(dictionaries, 'en', 'solo.es'), 'solo.es');
});

test('translate cae al español si la clave falta en el idioma activo', () => {
  const partialDictionaries = { es: { greeting: 'Hola' }, en: {}, pt: {} };
  assert.equal(translate(partialDictionaries, 'en', 'greeting'), 'Hola');
});

test('pickLanguage prioriza el primer candidato válido', () => {
  assert.equal(pickLanguage('en', 'pt'), 'en');
  assert.equal(pickLanguage(undefined, 'pt'), 'pt');
  assert.equal(pickLanguage(null, 'fr'), 'es');
});
```

- [ ] **Step 2: Ejecuta la prueba y confirma que falla**

Run: `npm test`
Expected: FAIL porque `js/i18n/core.js` no existe.

- [ ] **Step 3: Implementa el núcleo**

Crea `js/i18n/core.js`:

```js
/**
 * Utilidades puras del sistema i18n.
 * No tocan el DOM: se pueden probar con `node --test`.
 */

export const LANGUAGES = ['es', 'en', 'pt'];

const warned = new Set();

export function getByPath(source, path) {
  if (!source || typeof path !== 'string') return undefined;

  return path.split('.').reduce(
    (value, key) =>
      value === null || value === undefined ? undefined : value[key],
    source
  );
}

export function interpolate(template, vars = {}) {
  if (typeof template !== 'string') return template;

  return template.replace(/\{(\w+)\}/g, (match, key) => {
    const value = vars[key];
    return value === undefined || value === null ? match : String(value);
  });
}

export function pluralForm(value, lang, vars = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;

  const count = Number(vars.count ?? 0);
  // En ES/EN/PT el cero usa la forma plural ("0 fotos", no "0 foto").
  // Intl.PluralRules('pt') clasifica 0 como "one"; se fuerza "other".
  const rule = count === 0 ? 'other' : new Intl.PluralRules(lang).select(count);
  return value[rule] ?? value.other ?? value.one ?? '';
}

export function translate(dictionaries, lang, key, vars = {}) {
  const primary = getByPath(dictionaries[lang], key);
  const fallback = getByPath(dictionaries.es, key);
  const value = primary === undefined ? fallback : primary;

  if (value === undefined) {
    if (!warned.has(key)) {
      warned.add(key);
      console.warn(`[i18n] Missing key: ${key}`);
    }
    return key;
  }

  const resolved = pluralForm(value, lang, vars);
  return typeof resolved === 'string' ? interpolate(resolved, vars) : resolved;
}

export function pickLanguage(...candidates) {
  return candidates.find((candidate) => LANGUAGES.includes(candidate)) ?? 'es';
}
```

- [ ] **Step 4: Añade el script de pruebas**

En `package.json`, dentro de `"scripts"`, añade:

```json
"test": "node --test tests"
```

- [ ] **Step 5: Ejecuta la prueba y confirma que pasa**

Run: `npm test`
Expected: PASS, 7 pruebas.

- [ ] **Step 6: Checkpoint**

Run: `npm test`
Expected: PASS. No hay commit porque el proyecto no es un repositorio git.

---

### Task 2: Diccionarios de interfaz ES/EN/PT

**Files:**
- Create: `js/i18n/es.js`
- Create: `js/i18n/en.js`
- Create: `js/i18n/pt.js`
- Create: `tests/i18n-dictionaries.test.js`

**Interfaces:**
- Consumes: `LANGUAGES` de `core.js` (solo para pruebas).
- Produces: tres exportaciones `default` con la misma forma de claves.

**Estructura obligatoria del diccionario**

Cada archivo exporta un objeto con esta forma, sin claves de más ni de menos:

```js
const es = {
  meta: { title, description, ogTitle, ogDescription },
  a11y: {
    skip, home, mainNav, mobileNav, menuOpen, menuClose,
    langChange, langMenu, filterWork, pagerPrev, pagerNext,
    lightbox, lightboxClose, lightboxPrev, lightboxNext,
    videoModal, videoClose,
  },
  nav: { work, services, best, skills, about, contact, talk, foot },
  hero: {
    label, rolesText, available, titleAria,
    lineSmall, lineBig, portraitAlt, scroll,
  },
  marquee: { roles },
  work: {
    eyebrow, titleHtml, lead, filterLabel, note, openImage,
    categories: { todo, retrato, bodas, eventos, producto, conciertos, urbano, naturaleza },
    count, countPartial,
  },
  reels: {
    eyebrow, titleHtml, lead, railLabel, prev, next, open, caption,
    items: {
      brand: { title, category },
      live: { title, category },
      vertical: { title, category },
      product: { title, category },
      aftermovie: { title, category },
    },
  },
  services: {
    eyebrow, titleHtml, lead, preview, ctaQuestion, ctaButton,
    items: {
      portrait: { title, short, description, tags, media },
      wedding: { title, short, description, tags, media },
      video: { title, short, description, tags, media },
      design: { title, short, description, tags, media },
      film: { title, short, description, tags, media },
    },
  },
  best: {
    eyebrow, titleHtml, lead, caseLabel, imageAlt,
    items: {
      concert: { title, category, client, description, tags },
      flower: { title, category, client, description, tags },
      dock: { title, category, client, description, tags },
      shalom: { title, category, client, description, tags },
      girlfriend: { title, category, client, description, tags },
      dusk: { title, category, client, description, tags },
      glass: { title, category, client, description, tags },
      team: { title, category, client, description, tags },
    },
  },
  skills: {
    eyebrow, titleHtml, lead, aiLabel, aiIntro, softLabel, softIntro, meterAria,
    levels: { basic, intermediate, advanced },
    tools: {
      photoshop: { area }, lightroom: { area }, premiere: { area },
      davinci: { area }, capcut: { area }, illustrator: { area }, aftereffects: { area },
    },
    ai: { imagegen: { name } },
    soft: { pose, narrative, color, editorial, detail, pressure, punctual, communication },
  },
  about: {
    eyebrow, titleHtml, caption, imageAlt,
    paragraphs,
    stats: { experience, projects, clients },
    pillars: {
      editorial: { title, text },
      process: { title, text },
      punctual: { title, text },
    },
  },
  contact: {
    eyebrow, titleHtml, label, note, downloadCv,
    qrAlt, qrLabel, qrText,
    cards: { instagram, whatsapp, phone, gmail },
    marquee,
  },
  footer: { mid, backToTop },
  language: {
    change, menu, status,
    names: { es, en, pt },
  },
  worksAlts: {
    'mg-0004': '…',
    // una clave por cada slug de js/data/works.js (89 en total)
  },
};

export default es;
```

- [ ] **Step 1: Escribe la prueba que falla**

Crea `tests/i18n-dictionaries.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import es from '../js/i18n/es.js';
import en from '../js/i18n/en.js';
import pt from '../js/i18n/pt.js';
import { works } from '../js/data/works.js';

const dictionaries = { es, en, pt };

function shape(value) {
  if (Array.isArray(value)) return value.map(shape);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, shape(value[key])])
    );
  }
  return typeof value;
}

function walkStrings(value, path, output) {
  if (typeof value === 'string') {
    output.push([path, value]);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => walkStrings(item, `${path}[${index}]`, output));
    return;
  }
  if (value && typeof value === 'object') {
    Object.entries(value).forEach(([key, item]) =>
      walkStrings(item, path ? `${path}.${key}` : key, output)
    );
  }
}

test('los tres diccionarios tienen la misma forma', () => {
  assert.deepEqual(shape(en), shape(es));
  assert.deepEqual(shape(pt), shape(es));
});

test('ningún texto de interfaz está vacío', () => {
  Object.entries(dictionaries).forEach(([lang, dictionary]) => {
    const strings = [];
    walkStrings(dictionary, '', strings);
    strings.forEach(([path, value]) => {
      assert.ok(value.trim().length > 0, `${lang}.${path} está vacío`);
    });
  });
});

test('cada foto de la galería tiene alt en los tres idiomas', () => {
  Object.entries(dictionaries).forEach(([lang, dictionary]) => {
    works.forEach((work) => {
      const alt = dictionary.worksAlts[work.slug];
      assert.equal(typeof alt, 'string', `${lang}: falta worksAlts.${work.slug}`);
      assert.ok(alt.trim().length > 0, `${lang}: worksAlts.${work.slug} está vacío`);
    });
  });
});
```

- [ ] **Step 2: Ejecuta la prueba y confirma que falla**

Run: `npm test`
Expected: FAIL porque `js/i18n/es.js` no existe.

- [ ] **Step 3: Crea `js/i18n/es.js`**

Copia los textos españoles actuales de `index.html` y `js/data/*` a la estructura anterior. Usa estos valores exactos para las claves de interfaz:

```js
const es = {
  meta: {
    title: 'DIEGOTVISUALS — Fotógrafo, Filmmaker y Diseñador Gráfico',
    description:
      'Portafolio creativo de DIEGOTVISUALS: fotografía, edición de video, filmmaking y diseño gráfico en Valencia, Venezuela.',
    ogTitle: 'DIEGOTVISUALS — Portafolio creativo',
    ogDescription: 'Fotografía, edición de video, filmmaking y diseño gráfico.',
  },
  a11y: {
    skip: 'Saltar al contenido',
    home: 'Inicio',
    mainNav: 'Navegación principal',
    mobileNav: 'Navegación móvil',
    menuOpen: 'Abrir menú',
    menuClose: 'Cerrar menú',
    langChange: 'Cambiar idioma',
    langMenu: 'Idioma',
    filterWork: 'Filtrar trabajo',
    pagerPrev: 'Ver las fotografías anteriores',
    pagerNext: 'Ver las fotografías siguientes',
    lightbox: 'Visor de imágenes',
    lightboxClose: 'Cerrar visor',
    lightboxPrev: 'Imagen anterior',
    lightboxNext: 'Imagen siguiente',
    videoModal: 'Reproductor de video vertical',
    videoClose: 'Cerrar reproductor',
  },
  nav: {
    work: 'Trabajo',
    services: 'Servicios',
    best: 'Mejores',
    skills: 'Skills',
    about: 'Sobre mí',
    contact: 'Contacto',
    talk: 'Hablemos',
    foot: 'Fotografía · Video · Diseño',
  },
  hero: {
    label: 'Presentación',
    rolesText: 'Fotógrafo · Editor de video',
    available: 'Disponible para proyectos',
    titleAria: 'Mi portafolio',
    lineSmall: 'MI',
    lineBig: 'PORTAFOLIO',
    portraitAlt: 'Retrato de Diego con gorro de lana',
    scroll: 'Scroll',
  },
  marquee: {
    roles: ['Fotógrafo', 'Editor de video', 'Filmmaker', 'Diseñador gráfico'],
  },
  work: {
    eyebrow: 'Mi trabajo',
    titleHtml: 'Trabajo que habla<br /><em>por sí solo</em>',
    lead:
      'Una selección de fotografía, retrato, producto y cobertura de eventos. Filtra por área y abre cada imagen para verla en grande.',
    filterLabel: 'Filtrar trabajo',
    note:
      'Cada proyecto se entrega editado, en alta resolución y en formatos listos para redes, impresión o pantalla.',
    openImage: 'Abrir imagen: {title}',
    categories: {
      todo: 'Todo',
      retrato: 'Retrato',
      bodas: 'Bodas',
      eventos: 'Eventos',
      producto: 'Producto',
      conciertos: 'Conciertos',
      urbano: 'Urbano',
      naturaleza: 'Naturaleza',
    },
    count: { one: '1 fotografía', other: '{count} fotografías' },
    countPartial: {
      one: '{shown} de 1 fotografía',
      other: '{shown} de {count} fotografías',
    },
  },
  reels: {
    eyebrow: 'Formatos verticales',
    titleHtml: 'Trabajo en <br /><em>edición</em>',
    lead:
      'Cinco ejemplos de piezas 9:16 para redes. Desliza el carrusel y pulsa play para ver cada video completo.',
    railLabel: 'Carrusel de videos verticales',
    prev: 'Videos anteriores',
    next: 'Videos siguientes',
    open: 'Ver {title}',
    caption: '{category} — {title}',
    items: {
      brand: { title: 'Reel de marca', category: 'Comercial' },
      live: { title: 'Evento en vivo', category: 'Concierto' },
      vertical: { title: 'Historia vertical', category: 'Contenido' },
      product: { title: 'Producto en movimiento', category: 'Comercial' },
      aftermovie: { title: 'Aftermovie', category: 'Evento' },
    },
  },
  services: {
    eyebrow: 'Servicios',
    titleHtml: 'Lo que puedo<br /><em>hacer por ti</em>',
    lead:
      'Desde una sesión de retrato hasta una pieza audiovisual completa. Cada servicio incluye dirección, producción y entrega final.',
    preview: 'Vista previa',
    ctaQuestion: '¿Tienes un proyecto distinto en mente?',
    ctaButton: 'Cuéntame la idea',
    items: {
      portrait: {
        title: 'Fotografía de retrato y moda',
        short: 'Retrato',
        description:
          'Sesiones en estudio o exteriores con dirección de pose, iluminación y retoque profesional. Ideal para retratos personales, books y marcas personales.',
        tags: ['Estudio', 'Exterior', 'Retoque'],
        media: ['Retrato con luz azul y magenta'],
      },
      wedding: {
        title: 'Bodas y eventos',
        short: 'Bodas',
        description:
          'Cobertura completa y discreta: ceremonia, recepción y retratos de pareja. Entrego una selección editada lista para imprimir y compartir.',
        tags: ['Cobertura', 'Ceremonia', 'Álbum'],
        media: ['Novios caminando en un campo abierto'],
      },
      video: {
        title: 'Edición de video y reels',
        short: 'Video',
        description:
          'Montaje, corrección de color, sonido y subtítulos para redes o formatos largos. Trabajo en Premiere Pro y DaVinci Resolve.',
        tags: ['Reels', 'Color', 'Sonido'],
        media: [
          'Reel editado número 1',
          'Reel editado número 2',
          'Edición de video en Adobe Premiere Pro',
        ],
      },
      design: {
        title: 'Diseño gráfico y branding',
        short: 'Diseño',
        description:
          'Identidad visual, piezas para redes, flyers y material impreso. Sistemas gráficos coherentes que funcionan en todos los formatos.',
        tags: ['Identidad', 'Redes', 'Impresos'],
        media: [
          'Diseño de portada en Adobe Photoshop',
          'Identidad visual de D Arias Food',
        ],
      },
      film: {
        title: 'Filmmaking y dirección audiovisual',
        short: 'Filmmaking',
        description:
          'Concepto, guion visual, rodaje y postproducción de piezas audiovisuales para marcas, artistas y proyectos personales.',
        tags: ['Concepto', 'Rodaje', 'Post'],
        media: ['Cantante bajo luz violeta'],
      },
    },
  },
  best: {
    eyebrow: 'Mejores trabajos',
    titleHtml: 'Ocho piezas<br /><em>que me fascinan</em>',
    lead:
      'Proyectos donde la luz, el concepto y la edición se alinearon. Cada caso resume una forma de trabajar.',
    caseLabel: 'Caso {number}',
    imageAlt: '{title} — {category}',
    items: {
      concert: {
        title: 'Evento Concierto',
        category: 'Concierto',
        client: 'Iglesia Todo x Jesús',
        description:
          'Fue un evento cristiano donde se presentaron varias agrupaciones, en la iglesia TODO X JESÚS ubicada en Parque Valencia, Carabobo.',
        tags: ['Concierto', 'Luz', 'Reportaje'],
      },
      flower: {
        title: 'Floración',
        category: 'Naturaleza',
        client: 'Proyecto personal',
        description:
          'Naturaleza en primer plano. Un ejercicio de textura, profundidad de campo y paciencia para encontrar el encuadre.',
        tags: ['Naturaleza', 'Textura', 'Detalle'],
      },
      dock: {
        title: 'Muelle',
        category: 'Urbano',
        client: 'Proyecto personal',
        description:
          'Paisaje costero en tonos suaves. La composición equilibra arquitectura, agua y vegetación en una sola respiración.',
        tags: ['Paisaje', 'Composición', 'Color'],
      },
      shalom: {
        title: 'Shalom',
        category: 'Urbano',
        client: 'Proyecto personal',
        description:
          'Un barco varado en la arena, en alguna parte de la Isla Margarita.',
        tags: ['Documental', 'Textura', 'B/N'],
      },
      girlfriend: {
        title: 'Mi novia',
        category: 'Retrato',
        client: 'Sesión personal',
        description:
          'Retrato de mi novia, la mujer que amo con todo mi corazón; amo su sonrisa.',
        tags: ['Retrato', 'Luz natural', 'Color'],
      },
      dusk: {
        title: 'Penumbra',
        category: 'Urbano',
        client: 'Proyecto personal',
        description:
          'Luz cálida detrás de una ventana. Geometría, desenfoque y penumbra para una imagen que se siente íntima.',
        tags: ['Abstracto', 'Luz', 'Textura'],
      },
      glass: {
        title: 'Geometría de vidrio',
        category: 'Arquitectura',
        client: 'Proyecto personal',
        description:
          'Arquitectura contemporánea. Líneas, reflejos y repetición: menos es más cuando la estructura habla por sí sola.',
        tags: ['Arquitectura', 'Líneas', 'Minimal'],
      },
      team: {
        title: 'Equipo',
        category: 'Deporte',
        client: 'Cobertura deportiva',
        description:
          'Cobertura deportiva infantil. Un retrato de equipo que celebra el juego, la complicidad y la energía de la cancha.',
        tags: ['Deporte', 'Retrato', 'Reportaje'],
      },
    },
  },
  skills: {
    eyebrow: 'Conocimiento y skills',
    titleHtml: 'Herramientas<br /><em>que domino</em>',
    lead:
      'Software de edición, retoque y diseño que uso a diario para llevar cada proyecto del concepto a la entrega.',
    aiLabel: 'IA',
    aiIntro:
      'Inteligencia artificial aplicada al trabajo. El nivel depende de cada herramienta.',
    softLabel: 'Además',
    softIntro:
      'Competencias que aplico en cada proyecto, del primer contacto a la entrega final.',
    meterAria: 'Nivel {level}',
    levels: {
      basic: 'Básico',
      intermediate: 'Intermedio',
      advanced: 'Avanzado',
    },
    tools: {
      photoshop: { area: 'Retoque y composición' },
      lightroom: { area: 'Revelado y color' },
      premiere: { area: 'Montaje y narrativa' },
      davinci: { area: 'Color grading' },
      capcut: { area: 'Reels y formatos cortos' },
      illustrator: { area: 'Identidad y vectores' },
      aftereffects: { area: 'Motion y títulos' },
    },
    ai: {
      imagegen: { name: 'Generación de imágenes' },
    },
    soft: {
      pose: 'Dirección de pose',
      narrative: 'Narrativa visual',
      color: 'Corrección de color',
      editorial: 'Diseño editorial',
      detail: 'Atención al detalle',
      pressure: 'Trabajo bajo presión',
      punctual: 'Entrega puntual',
      communication: 'Comunicación con clientes',
    },
  },
  about: {
    eyebrow: 'Sobre mí',
    titleHtml: 'Detrás de<br /><em>la cámara</em>',
    caption: 'Retrato · Sesión personal',
    imageAlt: 'Retrato del autor',
    paragraphs: [
      'Soy fotógrafo, editor de video y diseñador gráfico. Trabajo entre la dirección de cámara y la mesa de edición, lo que me permite acompañar un proyecto completo: la idea, el rodaje, el color y la entrega final.',
      'Mi estilo busca la luz natural, los encuadres limpios y una edición que se sienta humana. Me interesa que cada pieza tenga intención: que una foto de boda se sienta como un recuerdo y que un reel detenga el pulso.',
      'He cubierto bodas, eventos deportivos, conciertos, sesiones de retrato y campañas de producto. Trabajo con marcas, familias y artistas que quieren imágenes con carácter.',
      'Estoy radicado en Valencia, Venezuela, y trabajo con clientes de todo el país y del exterior.',
    ],
    stats: {
      experience: 'Años de experiencia',
      projects: 'Proyectos entregados',
      clients: 'Clientes satisfechos',
    },
    pillars: {
      editorial: {
        title: 'Mirada editorial',
        text: 'Composición limpia, luz cuidada y atención al detalle.',
      },
      process: {
        title: 'Del rodaje a la entrega',
        text: 'Fotografía, video, color y diseño bajo una misma dirección.',
      },
      punctual: {
        title: 'Entrega puntual',
        text: 'Flujos claros, comunicación directa y fechas que se respetan.',
      },
    },
  },
  contact: {
    eyebrow: 'Contacto',
    titleHtml: 'Hagamos algo<br /><em>que se recuerde</em>',
    label: 'Escríbeme directamente',
    note:
      'Respondo normalmente en menos de 24 horas. Cuéntame qué tienes en mente, fechas y referencias.',
    downloadCv: 'Descargar CV',
    qrAlt: 'Código QR del perfil de Instagram de DIEGOTVISUALS',
    qrLabel: 'Instagram',
    qrText: 'Escanea el código y abre mi perfil al instante.',
    cards: {
      instagram: 'Instagram',
      whatsapp: 'WhatsApp',
      phone: 'Teléfono',
      gmail: 'Gmail',
    },
    marquee: 'Hablemos',
  },
  footer: {
    mid: 'Fotografía · Video · Diseño',
    backToTop: 'Volver arriba',
  },
  language: {
    change: 'Cambiar idioma',
    menu: 'Idioma',
    status: 'Idioma cambiado a {language}',
    names: {
      es: 'español',
      en: 'inglés',
      pt: 'portugués',
    },
  },
  worksAlts: {
    // Copia aquí los 89 textos `alt` de js/data/works.js, usando el slug como clave.
  },
};

export default es;
```

- [ ] **Step 4: Crea `js/i18n/en.js` y `js/i18n/pt.js`**

Copia la estructura exacta de `es.js` y traduce todos los valores. Usa estas decisiones cerradas:

| Español | English | Português (Brasil) |
| --- | --- | --- |
| Trabajo | Work | Trabalho |
| Servicios | Services | Serviços |
| Mejores | Selected | Melhores |
| Sobre mí | About | Sobre mim |
| Contacto | Contact | Contato |
| Hablemos | Let's talk | Vamos conversar |
| Mi trabajo | My work | Meu trabalho |
| Formatos verticales | Vertical formats | Formatos verticais |
| Mejores trabajos | Selected work | Melhores trabalhos |
| Vista previa | Preview | Prévia |
| Descargar CV | Download CV | Baixar CV |
| Volver arriba | Back to top | Voltar ao topo |
| Fotografía · Video · Diseño | Photography · Video · Design | Fotografia · Vídeo · Design |
| Básico / Intermedio / Avanzado | Basic / Intermediate / Advanced | Básico / Intermediário / Avançado |
| Disponible para proyectos | Available for projects | Disponível para projetos |
| Mi portafolio | My portfolio | Meu portfólio |

Reglas de traducción:

- Portugués de Brasil: “vídeo”, “contato”, “projeto”, “equipe”, “celular” solo si aparece; trata al lector de “você” implícito, sin tuteo.
- Inglés natural, sin calcos: “Selected work”, no “Better works”; “Eight pieces I love”, no “Eight pieces that fascinate me”.
- Mantén nombres propios, marcas de software, “DIEGOTVISUALS”, “Instagram”, “WhatsApp”, “Gmail”, correo, teléfono y “Valencia, Venezuela”.
- Los arrays `tags`, `media`, `paragraphs` y `roles` deben conservar la misma longitud que en español. La prueba de forma lo exige.
- `worksAlts` debe tener una traducción descriptiva por cada slug. No dejes ningún alt en español salvo nombres propios.

- [ ] **Step 5: Ejecuta la prueba y corrige claves faltantes**

Run: `npm test`
Expected: PASS. Si falla, el mensaje indica la ruta exacta de la clave que falta o está vacía.

- [ ] **Step 6: Checkpoint**

Run: `npm test`
Expected: PASS.

---

### Task 3: Diccionarios de contenido y campos estructurales

**Files:**
- Modify: `js/data/works.js`
- Modify: `js/data/services.js`
- Modify: `js/data/best-works.js`
- Modify: `js/data/skills.js`
- Modify: `js/data/videos.js`
- Modify: `js/data/site.js`
- Modify: `tests/i18n-dictionaries.test.js`

**Interfaces:**
- Consumes: diccionarios de Tarea 2.
- Produces:
  - `works`: `{ slug, w, h, cat }[]`; `categories`: `{ id }[]`.
  - `services`: `{ id, number, tagCount, media, rotate? }[]`.
  - `bestWorks`: `{ id, slug, year }[]`.
  - `tools`: `{ id, name, rank, areaKey }[]`; `aiTools`: `{ id, name?, nameKey?, rank }[]`; `softSkills`: `string[]`.
  - `verticalVideos`: `{ id, src, poster }[]`.
  - `site`: `{ name, initials, city, available, email, phoneLabel, phoneHref, whatsapp, whatsappLabel, instagram, instagramLabel, cv, cvName, stats }`.

> **Importante:** esta tarea **solo añade** los campos nuevos (`id`, `rank`, `areaKey`, `tagCount`, etc.). Conserva los campos de texto antiguos (`alt`, `label`, `title`, `short`, `description`, `tags`, `level`, `area`, `category`, `client`, `roles`, `about`, `stats[].label`) hasta la Tarea 13.5. Así los módulos que aún no se han migrado siguen funcionando y cada checkpoint es ejecutable. Los bloques de código muestran la **forma final tras la limpieza**, no la forma intermedia: no reemplaces el archivo completo todavía.

- [ ] **Step 1: Amplía la prueba de cobertura**

Añade a `tests/i18n-dictionaries.test.js`:

```js
import { categories } from '../js/data/works.js';
import { services } from '../js/data/services.js';
import { bestWorks } from '../js/data/best-works.js';
import { tools, aiTools, softSkills } from '../js/data/skills.js';
import { verticalVideos } from '../js/data/videos.js';

// `works` ya se importa arriba para la prueba de alts; no lo dupliques.
const levelKey = (rank) => ({ 1: 'basic', 2: 'intermediate', 3: 'advanced' })[rank];

test('categorías, servicios, casos, skills y reels tienen textos en los tres idiomas', () => {
  Object.entries(dictionaries).forEach(([lang, dictionary]) => {
    categories.forEach((category) => {
      assert.ok(dictionary.work.categories[category.id], `${lang}: categoría ${category.id}`);
    });

    services.forEach((service) => {
      const item = dictionary.services.items[service.id];
      assert.ok(item, `${lang}: servicio ${service.id}`);
      assert.equal(item.tags.length, service.tagCount, `${lang}: tags de ${service.id}`);
      assert.equal(item.media.length, service.media.length, `${lang}: media de ${service.id}`);
    });

    bestWorks.forEach((work) => {
      const item = dictionary.best.items[work.id];
      assert.ok(item, `${lang}: caso ${work.id}`);
      assert.equal(item.tags.length, 3, `${lang}: tags de ${work.id}`);
    });

    tools.forEach((tool) => {
      assert.ok(
        dictionary.skills.tools[tool.areaKey]?.area,
        `${lang}: área ${tool.areaKey}`
      );
      assert.ok(dictionary.skills.levels[levelKey(tool.rank)], `${lang}: nivel ${tool.rank}`);
    });

    aiTools.forEach((tool) => {
      assert.ok(dictionary.skills.levels[levelKey(tool.rank)], `${lang}: nivel IA ${tool.rank}`);
      if (tool.nameKey) assert.ok(dictionary.skills.ai[tool.nameKey], `${lang}: IA ${tool.nameKey}`);
    });

    softSkills.forEach((skill) => {
      assert.ok(dictionary.skills.soft[skill], `${lang}: soft skill ${skill}`);
    });

    verticalVideos.forEach((video) => {
      assert.ok(dictionary.reels.items[video.id], `${lang}: reel ${video.id}`);
    });
  });
});
```

Consolida estos imports con los que ya existen al inicio de `tests/i18n-dictionaries.test.js`; no repitas `works`.

- [ ] **Step 2: Ejecuta la prueba y confirma que falla**

Run: `npm test`
Expected: FAIL porque los datos aún tienen campos de texto y no existen los ids nuevos.

- [ ] **Step 3: Añade `id` a las categorías y conserva los alts en `js/data/works.js`**

Añade `id` a cada categoría y deja `works` con `slug`, `w`, `h`, `cat`, **sin borrar todavía `alt` ni `label`**. Esta es la forma final tras la Tarea 13.5:

```js
export const categories = [
  { id: 'todo' },
  { id: 'retrato' },
  { id: 'bodas' },
  { id: 'eventos' },
  { id: 'producto' },
  { id: 'conciertos' },
  { id: 'urbano' },
  { id: 'naturaleza' },
];

export const works = [
  { slug: 'mg-0004', w: 2400, h: 3600, cat: 'eventos' },
  // …las 89 entradas actuales, sin `alt`
];

export const getWorkImage = (slug, width = 1000, format = 'webp') =>
  `/img/works/${slug}-${width}.${format}`;
```

No borres todavía `works[].alt` ni `categories[].label`; se eliminan en la Tarea 13.5.

- [ ] **Step 4: Añade `id` y `tagCount` a `js/data/services.js`**

Añade `id` y `tagCount` a cada servicio; conserva `title`, `short`, `description`, `tags` y los `alt` de `media` hasta la Tarea 13.5. Los helpers `work()` y `service()` pueden seguir aceptando `alt` por ahora. Esta es la forma final tras la limpieza:

```js
const work = (slug, width = 1000) => ({
  type: 'image',
  src: `/img/works/${slug}-${width}.avif`,
  fallback: `/img/works/${slug}-${width}.webp`,
});

const service = (slug) => ({
  type: 'image',
  src: `/img/services/${slug}-800.avif`,
  fallback: `/img/services/${slug}-800.webp`,
});

export const services = [
  {
    id: 'portrait',
    number: '01',
    tagCount: 3,
    media: [work('mg-7832-1')],
  },
  {
    id: 'wedding',
    number: '02',
    tagCount: 3,
    media: [work('mg-3378-1')],
  },
  {
    id: 'video',
    number: '03',
    tagCount: 3,
    media: [
      { type: 'video', src: '/video/reel-1.mp4', poster: '/video/reel-1.jpg' },
      { type: 'video', src: '/video/reel-2.mp4', poster: '/video/reel-2.jpg' },
      service('edicion'),
    ],
    rotate: { range: [3000, 5000] },
  },
  {
    id: 'design',
    number: '04',
    tagCount: 3,
    media: [service('diseno-grafico'), service('branding')],
    rotate: { interval: 1500 },
  },
  {
    id: 'film',
    number: '05',
    tagCount: 3,
    media: [work('mg-8926')],
  },
];
```

No cambies aún las firmas de `work()`/`service()` ni borres los `alt`: los módulos actuales los usan. La limpieza llega en la Tarea 13.5.

- [ ] **Step 5: Añade `id` a `js/data/best-works.js`**

Añade `id` a cada caso; conserva `title`, `category`, `client`, `description` y `tags` hasta la Tarea 13.5. Esta es la forma final tras la limpieza:

```js
export const bestWorks = [
  { id: 'concert', slug: 'img-20241201-012441-550', year: '2024' },
  { id: 'flower', slug: 'mg-1677', year: '2025' },
  { id: 'dock', slug: 'mg-2098', year: '2025' },
  { id: 'shalom', slug: 'mg-2112', year: '2024' },
  { id: 'girlfriend', slug: 'mg-2397', year: '2025' },
  { id: 'dusk', slug: 'img-4438-01', year: '2025' },
  { id: 'glass', slug: 'mg-7654', year: '2025' },
  { id: 'team', slug: 'dsc02444', year: '2024' },
];
```

- [ ] **Step 6: Añade `id`, `rank`, `areaKey` y `nameKey` a `js/data/skills.js`**

Añade los campos nuevos; conserva `level`, `area` y los nombres de `aiTools` hasta la Tarea 13.5. `softSkills` puede pasar ya a `string[]`: el módulo actual las renderiza igual porque solo usa el valor. Esta es la forma final tras la limpieza:

```js
export const tools = [
  { id: 'photoshop', name: 'Adobe Photoshop', rank: 2, areaKey: 'photoshop' },
  { id: 'lightroom', name: 'Adobe Lightroom', rank: 3, areaKey: 'lightroom' },
  { id: 'premiere', name: 'Adobe Premiere Pro', rank: 2, areaKey: 'premiere' },
  { id: 'davinci', name: 'DaVinci Resolve', rank: 1, areaKey: 'davinci' },
  { id: 'capcut', name: 'CapCut', rank: 3, areaKey: 'capcut' },
  { id: 'illustrator', name: 'Adobe Illustrator', rank: 2, areaKey: 'illustrator' },
  { id: 'aftereffects', name: 'Adobe After Effects', rank: 1, areaKey: 'aftereffects' },
];

export const aiTools = [
  { id: 'opencode', name: 'OpenCode', rank: 3 },
  { id: 'claude', name: 'Claude', rank: 3 },
  { id: 'chatgpt', name: 'ChatGPT', rank: 3 },
  { id: 'higgsfield', name: 'Higgsfield', rank: 1 },
  { id: 'imagegen', nameKey: 'imagegen', rank: 2 },
];

export const softSkills = [
  'pose',
  'narrative',
  'color',
  'editorial',
  'detail',
  'pressure',
  'punctual',
  'communication',
];
```

- [ ] **Step 7: Añade `id` a `js/data/videos.js`**

Añade `id` a cada video; conserva `title` y `category` hasta la Tarea 13.5. Esta es la forma final tras la limpieza:

```js
export const verticalVideos = [
  { id: 'brand', src: '/video/reel-1.mp4?v=2', poster: '/video/reel-poster-1.webp' },
  { id: 'live', src: '/video/reel-2.mp4?v=2', poster: '/video/reel-poster-2.webp' },
  { id: 'vertical', src: '/video/reel-1.mp4?v=2', poster: '/video/reel-poster-3.webp' },
  { id: 'product', src: '/video/reel-2.mp4?v=2', poster: '/video/reel-poster-4.webp' },
  { id: 'aftermovie', src: '/video/reel-1.mp4?v=2', poster: '/video/reel-poster-5.webp' },
];
```

- [ ] **Step 8: Añade `id` a las estadísticas y prepara los CV en `js/data/site.js`**

Añade `id` a cada stat y cambia `cv`/`cvName` a mapas por idioma. Conserva `roles`, `about` y `stats[].label` hasta la Tarea 13.5, porque `marquee.js` y `about.js` aún los usan. La forma intermedia es:

```js
export const site = {
  name: 'DIEGOTVISUALS',
  initials: 'DV',
  city: 'VALENCIA, VENEZUELA',
  available: true,

  // Temporal hasta la Tarea 13.5: marquee.js usa site.roles
  roles: ['Fotógrafo', 'Editor de video', 'Filmmaker', 'Diseñador gráfico'],

  email: 'diegotvisuals@gmail.com',
  phoneLabel: '+58 (424) 430-8107',
  phoneHref: 'tel:+584244308107',
  whatsapp: 'https://wa.me/qr/NLQKUIZXPUHNJ1',
  whatsappLabel: '+58 (424) 430-8107',

  instagram: 'https://www.instagram.com/diegot_visuals',
  instagramLabel: '@diegot_visuals',

  cv: {
    es: '/cv/CV-DIEGOTVISUALS.pdf',
    en: '/cv/CV-DIEGOTVISUALS-EN.pdf',
    pt: '/cv/CV-DIEGOTVISUALS-PT.pdf',
  },
  cvName: {
    es: 'CV-DIEGOTVISUALS.pdf',
    en: 'CV-DIEGOTVISUALS-EN.pdf',
    pt: 'CV-DIEGOTVISUALS-PT.pdf',
  },

  stats: [
    { id: 'experience', value: 5, suffix: '+', label: 'Años de experiencia' },
    { id: 'projects', value: 50, suffix: '+', label: 'Proyectos entregados' },
    { id: 'clients', value: 50, suffix: '+', label: 'Clientes satisfechos' },
  ],

  // Temporal hasta la Tarea 13.5: about.js usa site.about
  about: {
    body: [
      'Soy fotógrafo, editor de video y diseñador gráfico. Trabajo entre la dirección de cámara y la mesa de edición, lo que me permite acompañar un proyecto completo: la idea, el rodaje, el color y la entrega final.',
      'Mi estilo busca la luz natural, los encuadres limpios y una edición que se sienta humana. Me interesa que cada pieza tenga intención: que una foto de boda se sienta como un recuerdo y que un reel detenga el pulso.',
      'He cubierto bodas, eventos deportivos, conciertos, sesiones de retrato y campañas de producto. Trabajo con marcas, familias y artistas que quieren imágenes con carácter.',
      'Estoy radicado en Valencia, Venezuela, y trabajo con clientes de todo el país y del exterior.',
    ],
    pillars: [
      { title: 'Mirada editorial', text: 'Composición limpia, luz cuidada y atención al detalle.' },
      { title: 'Del rodaje a la entrega', text: 'Fotografía, video, color y diseño bajo una misma dirección.' },
      { title: 'Entrega puntual', text: 'Flujos claros, comunicación directa y fechas que se respetan.' },
    ],
  },
};
```

Los campos marcados como temporales se eliminan en la Tarea 13.5.

- [ ] **Step 9: Ejecuta la prueba y corrige**

Run: `npm test`
Expected: PASS. La prueba verifica que cada id de dato tiene su texto en ES/EN/PT.

- [ ] **Step 10: Checkpoint**

Run: `npm test`
Expected: PASS.

---

### Task 4: Runtime i18n, bindings y arranque sin flash

**Files:**
- Create: `js/i18n/index.js`
- Modify: `index.html` (script inline en `<head>`)
- Modify: `css/base.css` (`i18n-pending`, `sr-only`, `--rune`)
- Modify: `js/main.js` (init primero)
- Modify: `js/modules/contact.js` (retirar `document.title`, roles, ubicación y footer)

**Interfaces:**
- Consumes: `core.js` (`translate`, `pickLanguage`, `LANGUAGES`), diccionarios, `rune.js` (`runRuneTransition`, se crea en Tarea 14; hasta entonces exporta un stub que resuelve).
- Produces:
  - `t(key, vars) => string | array`
  - `getLanguage() => 'es'|'en'|'pt'`
  - `initI18n() => void`
  - `setLanguage(lang, { animate = true }) => void`
  - `bindText(el, key, vars?)`, `bindHtml(el, key, vars?)`, `bindAttr(el, attr, key, vars?)`, `bindAll(root?)`
  - `key` y `vars` pueden ser valores o funciones sin argumentos; las funciones se evalúan en cada aplicación. Eso permite que el contador de la galería cambie de clave plural sin re-renderizar.
  - `applyTranslations() => HTMLElement[]`
  - `onLanguageChange(cb) => () => void`

- [ ] **Step 1: Crea `js/i18n/rune.js` con un stub temporal**

Para que Task 4 sea verificable antes de construir el motor, crea el archivo con las utilidades puras y un stub de la transición. En la Tarea 14 se reemplaza el stub por el motor real.

```js
export const RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';

export function runRuneTransition() {
  return Promise.resolve();
}

export function cancelRuneTransition() {}
```

- [ ] **Step 2: Crea `js/i18n/index.js`**

```js
import { LANGUAGES, pickLanguage, translate } from './core.js';
import { cancelRuneTransition, runRuneTransition } from './rune.js';
import es from './es.js';
import en from './en.js';
import pt from './pt.js';

const dictionaries = { es, en, pt };
const SUPPORTED = new Set(LANGUAGES);
const STORAGE_KEY = 'dgv-lang';

let current = 'es';
let initialized = false;
let transitionId = 0;
let announceFrame = null;
const bindings = new Map();
const listeners = new Set();

const reduceMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function getLanguage() {
  return current;
}

export function t(key, vars = {}) {
  return translate(dictionaries, current, key, vars);
}

function resolveVars(vars) {
  return typeof vars === 'function' ? vars() : vars ?? {};
}

function resolveKey(key) {
  return typeof key === 'function' ? key() : key;
}

function ensureRecord(el) {
  let record = bindings.get(el);
  if (!record) {
    record = { text: null, html: null, attrs: new Map() };
    bindings.set(el, record);
  }
  return record;
}

function applyBinding(binding) {
  const value = t(resolveKey(binding.key), resolveVars(binding.vars));
  const changed = binding.last !== value;

  if (binding.type === 'text') {
    binding.el.textContent = String(value);
  } else if (binding.type === 'html') {
    binding.el.innerHTML = String(value);
  } else if (changed) {
    binding.el.setAttribute(binding.attr, String(value));
  }

  binding.last = value;
  return changed;
}

export function bindText(el, key, vars) {
  if (!el) return;
  const record = ensureRecord(el);
  record.html = null;
  record.text = { el, key, vars, type: 'text', last: undefined };
  applyBinding(record.text);
}

export function bindHtml(el, key, vars) {
  if (!el) return;
  const record = ensureRecord(el);
  record.text = null;
  record.html = { el, key, vars, type: 'html', last: undefined };
  applyBinding(record.html);
}

export function bindAttr(el, attr, key, vars) {
  if (!el) return;
  const record = ensureRecord(el);
  const binding = { el, key, vars, type: 'attr', attr, last: undefined };
  record.attrs.set(attr, binding);
  applyBinding(binding);
}

function queryAll(root, selector) {
  const matches = root.matches?.(selector) ? [root] : [];
  return [...matches, ...root.querySelectorAll(selector)];
}

export function bindAll(root = document) {
  queryAll(root, '[data-i18n]').forEach((el) => bindText(el, el.dataset.i18n));
  queryAll(root, '[data-i18n-html]').forEach((el) => bindHtml(el, el.dataset.i18nHtml));

  queryAll(root, '[data-i18n-attr]').forEach((el) => {
    el.dataset.i18nAttr.split(';').forEach((pair) => {
      const [attr, key] = pair.split(':').map((part) => part.trim());
      if (attr && key) bindAttr(el, attr, key);
    });
  });
}

export function applyTranslations() {
  const changedElements = new Set();

  // No se eliminan los enlaces de los nodos desconectados: las tarjetas de la
  // galería se reutilizan al cambiar de página y deben llegar al DOM ya
  // traducidas. El motor de runas sí ignora todo lo que no esté conectado.
  bindings.forEach((record, el) => {
    let textChanged = false;
    if (record.text) textChanged = applyBinding(record.text) || textChanged;
    if (record.html) textChanged = applyBinding(record.html) || textChanged;
    record.attrs.forEach((binding) => applyBinding(binding));

    if (textChanged && (record.text || record.html) && el.isConnected) {
      changedElements.add(el);
    }
  });

  return [...changedElements];
}

function readStoredLanguage() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function persistLanguage(lang) {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* modo privado o almacenamiento bloqueado */
  }
}

function initialLanguage() {
  const boot = typeof window !== 'undefined' ? window.__DGV_LANG__ : undefined;
  const param =
    typeof location !== 'undefined'
      ? new URLSearchParams(location.search).get('lang')
      : null;
  return pickLanguage(param, boot, readStoredLanguage(), 'es');
}

function syncUrl(lang) {
  if (typeof history === 'undefined') return;

  try {
    const url = new URL(location.href);
    if (lang === 'es') url.searchParams.delete('lang');
    else url.searchParams.set('lang', lang);
    history.replaceState(history.state, '', url.toString());
  } catch {
    /* file:// o historial restringido */
  }
}

function setMeta(attribute, value, content) {
  const node = document.querySelector(`meta[${attribute}="${value}"]`);
  if (node) node.setAttribute('content', content);
}

function applyMeta() {
  document.title = t('meta.title');
  setMeta('name', 'description', t('meta.description'));
  setMeta('property', 'og:title', t('meta.ogTitle'));
  setMeta('property', 'og:description', t('meta.ogDescription'));
}

function announce(lang) {
  const status = document.getElementById('lang-status');
  if (!status) return;

  status.textContent = '';
  if (announceFrame) cancelAnimationFrame(announceFrame);
  announceFrame = requestAnimationFrame(() => {
    status.textContent = t('language.status', {
      language: t(`language.names.${lang}`),
    });
  });
}

export function initI18n() {
  if (initialized) return;

  current = initialLanguage();
  initialized = true;

  document.documentElement.lang = current;
  document.documentElement.dataset.lang = current;

  bindAll(document);
  applyTranslations();
  applyMeta();

  persistLanguage(current);
  syncUrl(current);
  document.documentElement.classList.remove('i18n-pending');
}

export function setLanguage(next, { animate = true } = {}) {
  if (!SUPPORTED.has(next)) return;
  if (!initialized) initI18n();
  if (next === current) return;

  const previous = current;
  const id = ++transitionId;
  cancelRuneTransition();
  current = next;

  document.documentElement.lang = next;
  document.documentElement.dataset.lang = next;
  persistLanguage(next);
  syncUrl(next);
  applyMeta();

  listeners.forEach((listener) => listener(next, previous));

  const changed = applyTranslations();
  const shouldAnimate =
    animate && previous !== next && !reduceMotion() && !document.hidden;

  if (shouldAnimate && changed.length) {
    runRuneTransition(changed).then(() => {
      if (id === transitionId) announce(next);
    });
  } else if (id === transitionId) {
    announce(next);
  }
}

export function onLanguageChange(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}
```

- [ ] **Step 3: Añade el script inline y el estado pendiente en `index.html`**

Dentro de `<head>`, antes de los `<link rel="stylesheet">`, añade:

```html
<script>
  (function () {
    var supported = ['es', 'en', 'pt'];
    var stored = null;
    try {
      stored = localStorage.getItem('dgv-lang');
    } catch (error) {
      stored = null;
    }
    var param = new URLSearchParams(location.search).get('lang');
    var lang = supported.indexOf(param) > -1
      ? param
      : supported.indexOf(stored) > -1
        ? stored
        : 'es';
    var root = document.documentElement;
    root.lang = lang;
    root.dataset.lang = lang;
    window.__DGV_LANG__ = lang;
    if (lang !== 'es') root.classList.add('i18n-pending');
    setTimeout(function () {
      root.classList.remove('i18n-pending');
    }, 2000);
  })();
</script>
```

- [ ] **Step 4: Añade CSS de arranque, utilidades y tinte**

En `css/base.css`, dentro de `:root`, añade:

```css
--rune: #e8c27a;
```

Al final, antes de `@media (prefers-reduced-motion: reduce)`, añade:

```css
html.i18n-pending [data-i18n],
html.i18n-pending [data-i18n-html],
html.i18n-pending [data-i18n-attr] {
  visibility: hidden;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}

.is-runing,
.is-runing * {
  color: var(--rune) !important;
  font-family: 'Segoe UI Historic', 'Noto Sans Runic', var(--font-body) !important;
  font-variant-ligatures: none;
}
```

- [ ] **Step 5: Inicializa i18n antes de los módulos**

En `js/main.js`, añade el import:

```js
import { initI18n } from './i18n/index.js';
```

Y al inicio de `bootstrap()`:

```js
document.documentElement.classList.add('js');
initI18n();
document.body.classList.remove('is-loading');
```

- [ ] **Step 6: Retira de `contact.js` las responsabilidades que ahora son de i18n**

Borra el bloque final de `initContact()` que empieza en:

```js
// Actualiza los textos estáticos del hero y del header con los datos reales
document.querySelectorAll('.brand__name').forEach((el) => {
```

y termina en:

```js
const footer = document.querySelector('.site-footer__inner p');
if (footer) footer.innerHTML = `© <span id="year">${new Date().getFullYear()}</span> ${site.name}`;
```

No lo reemplaces por nada; i18n y el HTML se encargan del título, roles y footer. El `year` se sigue actualizando unas líneas más arriba.

- [ ] **Step 7: Verifica el arranque con `?lang=en`**

Con el servidor de desarrollo (`npm run dev`) o `vite preview`, abre `http://localhost:5173/?lang=en` en una pestaña nueva sin `localStorage` y evalúa:

```js
({
  lang: document.documentElement.lang,
  pending: document.documentElement.classList.contains('i18n-pending'),
  nav: document.querySelector('.site-nav a[href="#trabajo"]')?.textContent.trim(),
  title: document.title,
  description: document.querySelector('meta[name="description"]')?.content,
})
```

Expected: `lang: 'en'`, `pending: false`, `nav: 'Work'`, título y description en inglés. No debe verse el texto español antes de aplicar las traducciones.

- [ ] **Step 8: Verifica prioridad URL sobre localStorage**

En la consola del navegador:

```js
localStorage.setItem('dgv-lang', 'pt');
location.href = '/?lang=en';
```

Expected: tras cargar, `document.documentElement.lang === 'en'` y `localStorage.getItem('dgv-lang') === 'en'`.

- [ ] **Step 9: Checkpoint**

Run: `npm test`
Expected: PASS. La prueba de diccionarios sigue pasando.

---

### Task 5: Botón y desplegable de idioma

**Files:**
- Modify: `index.html` (cabecera, menú y región de estado)
- Create: `js/modules/language.js`
- Modify: `js/modules/nav.js` (interbloqueo con el menú móvil y aria del toggle)
- Modify: `js/main.js` (init del selector)
- Modify: `css/layout.css` (botón y desplegable)
- Modify: `css/responsive.css` (móvil)

**Interfaces:**
- Consumes: `getLanguage`, `setLanguage`, `t`, `onLanguageChange` de `js/i18n/index.js`.
- Produces: `initLanguage()`; eventos `dgv:langopen` y `dgv:menuopen`.

- [ ] **Step 1: Añade el markup en `index.html`**

Dentro de `.site-header__actions`, antes del enlace “Hablemos”:

```html
<div class="lang" data-i18n-skip-rune>
  <button
    class="lang__button"
    id="lang-button"
    type="button"
    aria-haspopup="menu"
    aria-expanded="false"
    aria-controls="lang-menu"
    aria-label="Cambiar idioma"
    data-i18n-attr="aria-label:a11y.langChange"
  >
    <svg
      class="lang__icon"
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9"></circle>
      <path
        d="M3 12h18M12 3c2.6 2.7 4 5.7 4 9s-1.4 6.3-4 9c-2.6-2.7-4-5.7-4-9s1.4-6.3 4-9Z"
      ></path>
    </svg>
    <span class="lang__code" id="lang-code">ES</span>
    <span class="lang__chevron" aria-hidden="true"></span>
  </button>

  <div
    class="lang__menu"
    id="lang-menu"
    role="menu"
    aria-label="Idioma"
    aria-hidden="true"
    data-i18n-attr="aria-label:a11y.langMenu"
  >
    <button class="lang__option" type="button" role="menuitemradio" aria-checked="true" data-lang="es">
      Español
    </button>
    <button class="lang__option" type="button" role="menuitemradio" aria-checked="false" data-lang="en">
      English
    </button>
    <button class="lang__option" type="button" role="menuitemradio" aria-checked="false" data-lang="pt">
      Português
    </button>
  </div>
</div>
```

Después de `</header>` (o al final del `body`, antes de los scripts), añade la región de estado:

```html
<p class="sr-only" id="lang-status" role="status" aria-live="polite" data-i18n-skip-rune></p>
```

- [ ] **Step 2: Escribe la prueba visual que falla**

Abre la página en Playwright y evalúa:

```js
({
  button: Boolean(document.getElementById('lang-button')),
  menu: Boolean(document.getElementById('lang-menu')),
  options: document.querySelectorAll('#lang-menu [data-lang]').length,
})
```

Expected antes de implementar: `button: false` y `options: 0`.

- [ ] **Step 3: Implementa `js/modules/language.js`**

```js
import { getLanguage, onLanguageChange, setLanguage } from '../i18n/index.js';

export function initLanguage() {
  const root = document.querySelector('.lang');
  const button = document.getElementById('lang-button');
  const menu = document.getElementById('lang-menu');
  const code = document.getElementById('lang-code');

  if (!root || !button || !menu) return;

  const options = [...menu.querySelectorAll('[data-lang]')];
  let open = false;

  const sync = () => {
    const lang = getLanguage();
    code.textContent = lang.toUpperCase();

    options.forEach((option) => {
      const active = option.dataset.lang === lang;
      option.classList.toggle('is-active', active);
      option.setAttribute('aria-checked', String(active));
    });
  };

  const setOpen = (next) => {
    if (open === next) return;
    open = next;

    root.classList.toggle('is-open', open);
    button.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-hidden', String(!open));

    if (open) {
      window.dispatchEvent(new CustomEvent('dgv:langopen'));
      const active = options.find((option) => option.dataset.lang === getLanguage());
      (active ?? options[0])?.focus();
    }
  };

  button.addEventListener('click', () => setOpen(!open));

  button.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
    }
  });

  menu.addEventListener('keydown', (event) => {
    const index = options.indexOf(document.activeElement);

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      const next = (index + delta + options.length) % options.length;
      options[next].focus();
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      options[event.key === 'Home' ? 0 : options.length - 1].focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      button.focus();
    } else if (event.key === 'Tab') {
      setOpen(false);
    }
  });

  options.forEach((option) => {
    option.addEventListener('click', () => {
      const lang = option.dataset.lang;
      setOpen(false);
      button.focus();
      setLanguage(lang);
    });
  });

  document.addEventListener('pointerdown', (event) => {
    if (!root.contains(event.target)) setOpen(false);
  });

  window.addEventListener('dgv:menuopen', () => setOpen(false));

  sync();
  onLanguageChange(sync);
}
```

- [ ] **Step 4: Añade estilos de escritorio en `css/layout.css`**

Después de `.site-header .btn--ghost`:

```css
.lang {
  position: relative;
  /* Sin JS el selector no funciona: se oculta hasta que html.js existe. */
  display: none;
}

html.js .lang {
  display: inline-flex;
}

.lang__button {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.55rem 0.2rem;
  font-size: 0.72rem;
  font-weight: 500;
  letter-spacing: 0.12em;
  line-height: 1;
}

.lang__icon {
  width: 15px;
  height: 15px;
  flex: none;
}

.lang__code {
  min-width: 1.4em;
  text-align: center;
}

.lang__chevron {
  width: 6px;
  height: 6px;
  border-right: 1px solid currentColor;
  border-bottom: 1px solid currentColor;
  transform: rotate(45deg) translateY(-1px);
  transition: transform 0.3s var(--ease);
}

.lang.is-open .lang__chevron {
  transform: rotate(225deg) translateY(-1px);
}

.lang__menu {
  position: absolute;
  top: calc(100% + 0.65rem);
  right: 0;
  z-index: 650;
  min-width: 172px;
  padding: 0.4rem;
  background: var(--ink);
  color: var(--white);
  border: 1px solid var(--line-light);
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.35);
  opacity: 0;
  visibility: hidden;
  transform: translateY(-6px);
  transition:
    opacity 0.25s var(--ease),
    transform 0.25s var(--ease),
    visibility 0.25s;
}

.lang.is-open .lang__menu {
  opacity: 1;
  visibility: visible;
  transform: translateY(0);
}

.lang__option {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 0.6rem;
  padding: 0.55rem 0.7rem;
  text-align: left;
  font-size: 0.74rem;
  letter-spacing: 0.04em;
  color: var(--white-70);
  border-radius: 2px;
}

.lang__option::before {
  content: '';
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: transparent;
  flex: none;
}

.lang__option:hover,
.lang__option:focus-visible {
  background: rgba(255, 255, 255, 0.08);
  color: var(--white);
}

.lang__option.is-active {
  color: var(--white);
}

.lang__option.is-active::before {
  background: var(--rune);
}
```

- [ ] **Step 5: Añade el ajuste móvil en `css/responsive.css`**

Dentro de `@media (max-width: 900px)`:

```css
.site-header__actions {
  gap: 0.35rem;
}

.lang__button {
  padding-inline: 0.15rem;
}

.lang__menu {
  right: -0.5rem;
}
```

- [ ] **Step 6: Conecta el selector y el menú móvil**

En `js/main.js`, importa e inicializa:

```js
import { initLanguage } from './modules/language.js';
```

Después de `initNav();` añade:

```js
initLanguage();
```

En `js/modules/nav.js`, importa:

```js
import { onLanguageChange, t } from '../i18n/index.js';
```

Sustituye las asignaciones de `aria-label` de `closeMenu` y `openMenu` por una función:

```js
const syncToggleLabel = () => {
  const open = document.body.classList.contains('menu-open');
  toggle?.setAttribute('aria-label', t(open ? 'a11y.menuClose' : 'a11y.menuOpen'));
};
```

Llama `syncToggleLabel()` al final de `closeMenu()` y de `openMenu()`, y una vez al inicio de `initNav()`. Añade `onLanguageChange(syncToggleLabel);`.

En `openMenu()`, añade al final:

```js
window.dispatchEvent(new CustomEvent('dgv:menuopen'));
```

Y antes del cierre de `initNav()`, añade:

```js
window.addEventListener('dgv:langopen', () => {
  if (document.body.classList.contains('menu-open')) closeMenu();
});
```

- [ ] **Step 7: Verifica el selector con teclado y clic**

En Playwright, con viewport 1440×900:

1. Clic en `#lang-button`; comprobar `aria-expanded="true"`, `.lang.is-open`, foco en la opción activa.
2. Flecha abajo, Enter; comprobar `document.documentElement.lang` y que el menú se cerró.
3. Reabrir, Escape; comprobar que el foco vuelve a `#lang-button` y `aria-expanded="false"`.
4. Clic fuera; comprobar que se cierra.
5. Viewport 390×844: comprobar que `#lang-button` y `.menu-toggle` son visibles y que `.site-header .btn--ghost` está oculto.
6. Abrir el menú de idioma y luego el menú móvil; comprobar que el de idioma se cierra. Y al revés.

Código de comprobación:

```js
({
  lang: document.documentElement.lang,
  expanded: document.getElementById('lang-button').getAttribute('aria-expanded'),
  active: document.activeElement?.id || document.activeElement?.dataset?.lang,
  bodyMenuOpen: document.body.classList.contains('menu-open'),
  langOpen: document.querySelector('.lang').classList.contains('is-open'),
})
```

Expected: estados coherentes, sin `aria-hidden` contradictorio y sin solapamiento visual.

- [ ] **Step 8: Checkpoint**

Run: `npm test`
Expected: PASS. Revisa visualmente el desplegable sobre el hero negro y sobre una sección clara.

### Task 6: Claves i18n en el HTML estático

**Files:**
- Modify: `index.html`

**Interfaces:**
- Consumes: diccionarios de Tarea 2, `bindAll()` de Tarea 4.
- Produces: HTML estático con `data-i18n`, `data-i18n-html` y `data-i18n-attr`; español como texto de respaldo sin JS.

- [ ] **Step 1: Traduce la cabecera, el skip link y el menú móvil**

Sustituye el bloque equivalente de `index.html` por el siguiente, **conservando dentro de `.site-header__actions` el bloque `.lang` completo que creaste en la Tarea 5**:

```html
<a class="skip-link" href="#contenido" data-i18n="a11y.skip">Saltar al contenido</a>

<header class="site-header">
  <a class="brand" href="#inicio" aria-label="Inicio" data-i18n-attr="aria-label:a11y.home">
    <span class="brand__mark" aria-hidden="true"></span>
    <span class="brand__name">DIEGOTVISUALS</span>
  </a>

  <nav class="site-nav" aria-label="Navegación principal" data-i18n-attr="aria-label:a11y.mainNav">
    <a href="#trabajo" data-i18n="nav.work">Trabajo</a>
    <a href="#servicios" data-i18n="nav.services">Servicios</a>
    <a href="#mejores" data-i18n="nav.best">Mejores</a>
    <a href="#skills" data-i18n="nav.skills">Skills</a>
    <a href="#sobre-mi" data-i18n="nav.about">Sobre mí</a>
  </nav>

  <div class="site-header__actions">
    <!-- Conserva aquí el bloque .lang de la Tarea 5, Step 1 -->
    <a class="btn btn--ghost" href="#contacto" data-i18n="nav.talk">Hablemos</a>
    <button
      class="menu-toggle"
      type="button"
      aria-label="Abrir menú"
      aria-expanded="false"
      aria-controls="menu-overlay"
    >
      <span></span><span></span>
    </button>
  </div>
</header>

<div class="menu-overlay" id="menu-overlay" aria-hidden="true">
  <nav class="menu-overlay__nav" aria-label="Navegación móvil" data-i18n-attr="aria-label:a11y.mobileNav">
    <a href="#trabajo"><span>01</span><span data-i18n="nav.work">Trabajo</span></a>
    <a href="#servicios"><span>02</span><span data-i18n="nav.services">Servicios</span></a>
    <a href="#mejores"><span>03</span><span data-i18n="nav.best">Mejores</span></a>
    <a href="#skills"><span>04</span><span data-i18n="nav.skills">Skills</span></a>
    <a href="#sobre-mi"><span>05</span><span data-i18n="nav.about">Sobre mí</span></a>
    <a href="#contacto"><span>06</span><span data-i18n="nav.contact">Contacto</span></a>
  </nav>
  <p class="menu-overlay__foot" data-i18n="nav.foot">Fotografía · Video · Diseño</p>
</div>
```

El `aria-label` del botón de menú lo gestiona `nav.js` en la Tarea 5; no lleva `data-i18n-attr` para que no compita con el estado abierto/cerrado.

- [ ] **Step 2: Traduce el hero**

```html
<section class="hero" id="inicio" aria-label="Presentación" data-i18n-attr="aria-label:hero.label">
  <!-- ...hero__glow y hero__reveal sin cambios... -->

  <div class="hero__meta hero__meta--top">
    <p class="hero__roles" id="hero-roles" data-i18n="hero.rolesText">Fotógrafo · Editor de video</p>
    <p class="hero__avail">
      <span class="dot" aria-hidden="true"></span>
      <span data-i18n="hero.available">Disponible para proyectos</span>
    </p>
  </div>

  <h1 class="hero__title" aria-label="Mi portafolio" data-i18n-attr="aria-label:hero.titleAria">
    <span class="hero__masthead">
      <span class="hero__line hero__line--small" data-i18n="hero.lineSmall">MI</span>
      <span class="hero__line hero__line--big" data-i18n="hero.lineBig">PORTAFOLIO</span>
    </span>
  </h1>

  <div class="hero__portrait" id="hero-portrait">
    <div class="hero__portrait-inner">
      <img
        class="hero__portrait-base"
        src="/img/portrait-1500.webp?v=4"
        srcset="/img/portrait-900.webp?v=4 900w, /img/portrait-1500.webp?v=4 1500w"
        sizes="(max-width: 700px) 78vw, 42vw"
        width="2352"
        height="2124"
        alt="Retrato de Diego con gorro de lana"
        data-i18n-attr="alt:hero.portraitAlt"
        fetchpriority="high"
        decoding="async"
      />
      <!-- ...las dos imágenes decorativas del retrato no cambian... -->
    </div>
  </div>

  <div class="hero__meta hero__meta--bottom">
    <p class="hero__location">VALENCIA, VENEZUELA</p>
    <a class="hero__scroll" href="#trabajo">
      <span data-i18n="hero.scroll">Scroll</span>
      <span class="hero__scroll-line" aria-hidden="true"></span>
    </a>
  </div>
</section>
```

No pongas `data-i18n` en `VALENCIA, VENEZUELA`: el spec lo excluye.

- [ ] **Step 3: Traduce las secciones de trabajo, reels, servicios y mejores**

```html
<!-- Trabajo -->
<p class="eyebrow"><span>01</span> <span data-i18n="work.eyebrow">Mi trabajo</span></p>
<h2 class="section-title" data-i18n-html="work.titleHtml">Trabajo que habla<br /><em>por sí solo</em></h2>
<p class="section-lead" data-i18n="work.lead">
  Una selección de fotografía, retrato, producto y cobertura de eventos.
  Filtra por área y abre cada imagen para verla en grande.
</p>

<div
  class="filters"
  id="work-filters"
  role="group"
  aria-label="Filtrar trabajo"
  data-i18n-attr="aria-label:work.filterLabel"
></div>

<div class="work-grid" id="work-grid" aria-live="polite"></div>

<div class="work-pager" id="work-pager" hidden>
  <button
    class="work-pager__btn"
    type="button"
    data-dir="prev"
    aria-label="Ver las fotografías anteriores"
    data-i18n-attr="aria-label:a11y.pagerPrev"
  >←</button>
  <span class="work-pager__info" id="work-pager-info">01 / 05</span>
  <button
    class="work-pager__btn"
    type="button"
    data-dir="next"
    aria-label="Ver las fotografías siguientes"
    data-i18n-attr="aria-label:a11y.pagerNext"
  >→</button>
</div>

<div class="work__foot">
  <p class="work__note">
    <span class="dot" aria-hidden="true"></span>
    <span data-i18n="work.note">
      Cada proyecto se entrega editado, en alta resolución y en formatos
      listos para redes, impresión o pantalla.
    </span>
  </p>
  <p class="work__count" id="work-count">89 fotografías</p>
</div>

<!-- Reels -->
<p class="eyebrow"><span>◆</span> <span data-i18n="reels.eyebrow">Formatos verticales</span></p>
<h2 class="section-title" data-i18n-html="reels.titleHtml">Trabajo en <br /><em>edición</em></h2>
<p class="section-lead" data-i18n="reels.lead">
  Cinco ejemplos de piezas 9:16 para redes. Desliza el carrusel y
  pulsa play para ver cada video completo.
</p>

<div
  class="reels__rail"
  id="reels-rail"
  aria-label="Carrusel de videos verticales"
  data-i18n-attr="aria-label:reels.railLabel"
></div>

<div class="reels__nav">
  <button
    class="reels__arrow"
    type="button"
    data-reel-dir="-1"
    aria-label="Videos anteriores"
    data-i18n-attr="aria-label:reels.prev"
  >←</button>
  <button
    class="reels__arrow"
    type="button"
    data-reel-dir="1"
    aria-label="Videos siguientes"
    data-i18n-attr="aria-label:reels.next"
  >→</button>
</div>

<!-- Servicios -->
<p class="eyebrow"><span>02</span> <span data-i18n="services.eyebrow">Servicios</span></p>
<h2 class="section-title" data-i18n-html="services.titleHtml">Lo que puedo<br /><em>hacer por ti</em></h2>
<p class="section-lead" data-i18n="services.lead">
  Desde una sesión de retrato hasta una pieza audiovisual completa.
  Cada servicio incluye dirección, producción y entrega final.
</p>

<p class="services-preview__cap">
  <span data-i18n="services.preview">Vista previa</span>
  <span id="services-preview-label"></span>
</p>

<div class="services-cta" data-reveal="a">
  <p data-i18n="services.ctaQuestion">¿Tienes un proyecto distinto en mente?</p>
  <a class="btn btn--solid" href="#contacto" data-i18n="services.ctaButton">Cuéntame la idea</a>
</div>

<!-- Mejores trabajos -->
<p class="eyebrow"><span>03</span> <span data-i18n="best.eyebrow">Mejores trabajos</span></p>
<h2 class="section-title" data-i18n-html="best.titleHtml">Ocho piezas<br /><em>que me fascinan</em></h2>
<p class="section-lead" data-i18n="best.lead">
  Proyectos donde la luz, el concepto y la edición se alinearon.
  Cada caso resume una forma de trabajar.
</p>
```

- [ ] **Step 4: Traduce skills, sobre mí y contacto**

```html
<!-- Skills -->
<p class="eyebrow"><span>04</span> <span data-i18n="skills.eyebrow">Conocimiento y skills</span></p>
<h2 class="section-title" data-i18n-html="skills.titleHtml">Herramientas<br /><em>que domino</em></h2>
<p class="section-lead" data-i18n="skills.lead">
  Software de edición, retoque y diseño que uso a diario para llevar
  cada proyecto del concepto a la entrega.
</p>

<p class="ai-tools__label" data-i18n="skills.aiLabel">IA</p>
<p class="ai-tools__intro" data-i18n="skills.aiIntro">
  Inteligencia artificial aplicada al trabajo. El nivel depende de
  cada herramienta.
</p>

<p class="soft__label" data-i18n="skills.softLabel">Además</p>
<p class="soft__intro" data-i18n="skills.softIntro">
  Competencias que aplico en cada proyecto, del primer contacto a
  la entrega final.
</p>

<!-- Sobre mí -->
<img
  src="/img/portrait-900.webp"
  width="900"
  height="812"
  alt="Retrato del autor"
  data-i18n-attr="alt:about.imageAlt"
  loading="lazy"
  decoding="async"
/>
<p class="about__caption" data-i18n="about.caption">Retrato · Sesión personal</p>

<p class="eyebrow"><span>05</span> <span data-i18n="about.eyebrow">Sobre mí</span></p>
<h2 class="section-title" data-i18n-html="about.titleHtml">Detrás de<br /><em>la cámara</em></h2>

<!-- Elimina por completo este párrafo vacío: about.js ya no usa site.about.lead -->
<!-- <p class="about__lead" id="about-lead" data-reveal="a"></p> -->

<!-- Contacto -->
<p class="eyebrow eyebrow--light"><span>06</span> <span data-i18n="contact.eyebrow">Contacto</span></p>
<h2 class="section-title section-title--huge" data-i18n-html="contact.titleHtml">
  Hagamos algo<br /><em>que se recuerde</em>
</h2>

<p class="contact__label" data-i18n="contact.label">Escríbeme directamente</p>
<p class="contact__note" data-i18n="contact.note">
  Respondo normalmente en menos de 24 horas. Cuéntame qué tienes en
  mente, fechas y referencias.
</p>

<a class="btn btn--outline" id="cv-button" href="/cv/CV-DIEGOTVISUALS.pdf" download="CV-DIEGOTVISUALS.pdf">
  <span data-i18n="contact.downloadCv">Descargar CV</span> <span aria-hidden="true">↓</span>
</a>

<img
  src="/img/qr-instagram.svg"
  width="1024"
  height="1024"
  alt="Código QR del perfil de Instagram de DIEGOTVISUALS"
  data-i18n-attr="alt:contact.qrAlt"
  loading="lazy"
/>
<p class="contact__qr-label" data-i18n="contact.qrLabel">Instagram</p>
<p data-i18n="contact.qrText">Escanea el código y abre mi perfil al instante.</p>
```

Mantén el texto `WhatsApp` del botón sin `data-i18n`: es una marca.

- [ ] **Step 5: Traduce footer y diálogos**

```html
<footer class="site-footer">
  <div class="container site-footer__inner">
    <p>© <span id="year">2026</span> DIEGOTVISUALS</p>
    <p class="site-footer__mid" data-i18n="footer.mid">Fotografía · Video · Diseño</p>
    <a href="#inicio" class="site-footer__top">
      <span data-i18n="footer.backToTop">Volver arriba</span> <span aria-hidden="true">↑</span>
    </a>
  </div>
</footer>

<dialog
  class="lightbox"
  id="lightbox"
  aria-label="Visor de imágenes"
  data-i18n-attr="aria-label:a11y.lightbox"
>
  <button
    class="lightbox__close"
    type="button"
    aria-label="Cerrar visor"
    data-i18n-attr="aria-label:a11y.lightboxClose"
  >
    <span></span><span></span>
  </button>
  <!-- ...stage sin cambios... -->
  <div class="lightbox__bar">
    <button
      class="lightbox__nav lightbox__nav--prev"
      type="button"
      aria-label="Imagen anterior"
      data-i18n-attr="aria-label:a11y.lightboxPrev"
    >←</button>
    <p class="lightbox__count" id="lightbox-count"></p>
    <button
      class="lightbox__nav lightbox__nav--next"
      type="button"
      aria-label="Imagen siguiente"
      data-i18n-attr="aria-label:a11y.lightboxNext"
    >→</button>
  </div>
</dialog>

<dialog
  class="video-modal"
  id="video-modal"
  aria-label="Reproductor de video vertical"
  data-i18n-attr="aria-label:a11y.videoModal"
>
  <button
    class="video-modal__close"
    type="button"
    aria-label="Cerrar reproductor"
    data-i18n-attr="aria-label:a11y.videoClose"
  >
    <span></span><span></span>
  </button>
  <!-- ...figure sin cambios... -->
</dialog>
```

- [ ] **Step 6: Verifica que el HTML no tenga claves huérfanas**

Ejecuta en PowerShell:

```powershell
$text = Get-Content index.html -Raw
$keys = [regex]::Matches($text, 'data-i18n(?:-html|-attr)?="([^"]+)"') |
  ForEach-Object { $_.Groups[1].Value -split ';' } |
  ForEach-Object { ($_ -split ':')[-1].Trim() } |
  Sort-Object -Unique
$keys
```

Expected: solo claves que existen en `js/i18n/es.js` (por ejemplo `a11y.skip`, `hero.lineBig`, `work.titleHtml`, `aria-label` no debe aparecer como clave). Si aparece `aria-label`, el atributo está mal formado.

- [ ] **Step 7: Checkpoint**

Con `npm run dev`, abre `/?lang=en` y comprueba en la consola:

```js
({
  skip: document.querySelector('.skip-link')?.textContent,
  nav: [...document.querySelectorAll('.site-nav a')].map((a) => a.textContent),
  hero: document.querySelector('.hero__line--big')?.textContent,
  work: document.querySelector('#trabajo .section-title')?.textContent,
  cv: document.querySelector('#cv-button span')?.textContent,
  lightbox: document.getElementById('lightbox')?.getAttribute('aria-label'),
})
```

Expected: `Saltar al contenido` → `Skip to content`; navegación `Work, Services, Selected, Skills, About`; hero `PORTFOLIO`; título de trabajo en inglés; `Download CV`; `Image viewer` o equivalente en el diccionario. Nada en español salvo marcas y datos de contacto.

---

### Task 7: Galería y lightbox traducidos sin perder estado

**Files:**
- Modify: `js/modules/work.js`
- Modify: `js/modules/lightbox.js`

**Interfaces:**
- Consumes: `t`, `bindText`, `bindAttr`, `bindAll` de `js/i18n/index.js`.
- Produces: tarjetas y filtros enlazados; contador con plural correcto; alt del lightbox por slug.

- [ ] **Step 1: Actualiza imports y elimina las etiquetas de los datos**

En `js/modules/work.js`, sustituye:

```js
import { works, categories } from '../data/works.js';
import { gsap, ScrollTrigger, prefersReducedMotion } from './scroll.js';

const imagePath = (slug, width, format = 'webp') =>
  `/img/works/${slug}-${width}.${format}`;
const labels = Object.fromEntries(categories.map((cat) => [cat.id, cat.label]));
```

por:

```js
import { works, categories } from '../data/works.js';
import { bindAll, bindAttr, bindText, t } from '../i18n/index.js';
import { gsap, ScrollTrigger, prefersReducedMotion } from './scroll.js';

const imagePath = (slug, width, format = 'webp') =>
  `/img/works/${slug}-${width}.${format}`;
```

- [ ] **Step 2: Reescribe `cardMarkup()` con claves y textos actuales**

```js
function cardMarkup(work, index) {
  const label = t(`work.categories.${work.cat}`);
  const alt = t(`worksAlts.${work.slug}`);
  const openLabel = t('work.openImage', { title: alt });
  const number = String(index + 1).padStart(2, '0');

  return `
    <figure class="work-card" data-cat="${work.cat}" data-slug="${work.slug}">
      <button
        class="work-card__btn"
        type="button"
        data-slug="${work.slug}"
        aria-label="${openLabel}"
      >
        <span class="work-card__skeleton" aria-hidden="true"></span>
        <picture>
          <source
            type="image/avif"
            data-srcset="${imagePath(work.slug, 480, 'avif')} 480w, ${imagePath(work.slug, 1000, 'avif')} 1000w, ${imagePath(work.slug, 1600, 'avif')} 1600w"
            sizes="(max-width: 680px) 50vw, (max-width: 1280px) 33vw, 25vw"
          />
          <img
            data-src="${imagePath(work.slug, 1000)}"
            data-srcset="${imagePath(work.slug, 480)} 480w, ${imagePath(work.slug, 1000)} 1000w, ${imagePath(work.slug, 1600)} 1600w"
            sizes="(max-width: 680px) 50vw, (max-width: 1280px) 33vw, 25vw"
            width="${work.w}"
            height="${work.h}"
            alt="${alt}"
            decoding="async"
          />
        </picture>
        <span class="work-card__overlay">
          <span class="work-card__cat">${label}</span>
          <span class="work-card__index">${number}</span>
          <span class="work-card__plus" aria-hidden="true">+</span>
        </span>
      </button>
    </figure>
  `;
}
```

- [ ] **Step 3: Enlaza cada tarjeta al crearla**

Dentro de `ordered.forEach((work, index) => { ... })`, después de `cards.set(...)`, añade:

```js
    const card = template.content.firstElementChild;
    cards.set(work.slug, card);

    bindText(card.querySelector('.work-card__cat'), `work.categories.${work.cat}`);
    bindAttr(card.querySelector('img'), 'alt', `worksAlts.${work.slug}`);
    bindAttr(
      card.querySelector('.work-card__btn'),
      'aria-label',
      'work.openImage',
      () => ({ title: t(`worksAlts.${work.slug}`) })
    );
```

La estructura completa del callback queda:

```js
  ordered.forEach((work, index) => {
    template.innerHTML = cardMarkup(work, index).trim();
    const card = template.content.firstElementChild;
    cards.set(work.slug, card);

    bindText(card.querySelector('.work-card__cat'), `work.categories.${work.cat}`);
    bindAttr(card.querySelector('img'), 'alt', `worksAlts.${work.slug}`);
    bindAttr(
      card.querySelector('.work-card__btn'),
      'aria-label',
      'work.openImage',
      () => ({ title: t(`worksAlts.${work.slug}`) })
    );
  });
```

No reemplaces `cards` por un re-render en cada cambio de idioma. Los nodos se reutilizan.

- [ ] **Step 4: Traduce los filtros y el contador**

Sustituye el bloque de `filters.innerHTML` por:

```js
  filters.innerHTML = categories
    .map(
      (cat, index) =>
        `<button class="filter${index === 0 ? ' is-active' : ''}" type="button" data-filter="${cat.id}" aria-pressed="${index === 0}" data-i18n="work.categories.${cat.id}">${t(`work.categories.${cat.id}`)}</button>`
    )
    .join('');

  bindAll(filters);
```

Sustituye `updateCount()` por:

```js
  const updateCount = () => {
    if (!countLabel) return;

    const total = filteredList().length;
    const shown = currentList.length;
    const pages = getPageCount();
    const key = pages > 1 ? 'work.countPartial' : 'work.count';

    bindText(countLabel, key, { shown, count: total });
  };
```

`bindText()` aplica el texto de inmediato y deja el enlace registrado para el próximo cambio de idioma. No hace falta un listener propio: `applyTranslations()` recalcula el plural.

- [ ] **Step 5: Abre el lightbox sin etiquetas externas**

Al final de `initWork()`, cambia:

```js
    lightbox.open({
      items: currentList,
      index: Math.max(0, index),
      labels,
    });
```

por:

```js
    lightbox.open({
      items: currentList,
      index: Math.max(0, index),
    });
```

- [ ] **Step 6: Traduce el alt del lightbox y actualízalo si cambia el idioma**

En `js/modules/lightbox.js`, añade el import:

```js
import { onLanguageChange, t } from '../i18n/index.js';
```

Sustituye `setImage` por:

```js
  const setImage = (slide, item) => {
    if (!item) return;

    slide.img.onerror = () => {
      slide.img.onerror = null;
      slide.img.src = imagePath(item.slug, 1600);
    };

    slide.img.src = imagePath(item.slug, 1600, 'avif');
    slide.img.alt = t(`worksAlts.${item.slug}`);
  };
```

Añade, antes del `return { open };`:

```js
  const paintAlts = () => {
    slides.forEach((slide) => {
      const item = items[wrap(index + slide.pos, items.length)];
      if (item) slide.img.alt = t(`worksAlts.${item.slug}`);
    });
  };

  onLanguageChange(() => {
    if (dialog.open) paintAlts();
  });
```

- [ ] **Step 7: Verifica que se conservan filtro, página y orden**

En Playwright, con viewport 1440×900:

1. Filtra `Retrato`; espera a que termine la animación.
2. Avanza una página si hay más de una.
3. Cambia a EN.
4. Comprueba que el filtro activo sigue siendo el mismo `data-filter`, que el número de página no cambió y que las tarjetas siguen en el mismo orden (`data-slug`).
5. Abre una tarjeta; comprueba que el `alt` del lightbox está en inglés.
6. Cambia a PT con el lightbox abierto; comprueba que el `alt` cambia sin recargar la imagen.

Código de comprobación:

```js
({
  filter: document.querySelector('.filter.is-active')?.dataset.filter,
  page: document.getElementById('work-pager-info')?.textContent.trim(),
  count: document.getElementById('work-count')?.textContent.trim(),
  first: document.querySelector('#work-grid .work-card')?.dataset.slug,
  lightboxAlt: document.querySelector('#lightbox .lightbox__slide[data-pos="0"] img')?.alt,
})
```

Expected: mismo `filter`, mismo `page`, mismo `first`; `count` con el plural del idioma; `lightboxAlt` traducido.

- [ ] **Step 8: Checkpoint**

Run: `npm test`
Expected: PASS.

---

### Task 8: Reels traducidos sin tocar la reproducción

**Files:**
- Modify: `js/modules/reels.js`

**Interfaces:**
- Consumes: `t`, `bindText`, `bindAttr` de `js/i18n/index.js`; `verticalVideos` con `id`.
- Produces: tarjetas enlazadas; título, categoría, `aria-label` y caption actualizados sin recrear `<video>`.

- [ ] **Step 1: Importa i18n y construye las tarjetas con textos actuales**

Sustituye el bloque `rail.innerHTML = ...` por:

```js
  rail.innerHTML = verticalVideos
    .map((video, index) => {
      const title = t(`reels.items.${video.id}.title`);
      const category = t(`reels.items.${video.id}.category`);
      const openLabel = t('reels.open', { title });

      return `
        <article class="reel-card" data-index="${index}" data-reel-id="${video.id}">
          <button class="reel-card__btn" type="button" data-index="${index}" aria-label="${openLabel}">
            <span class="reel-card__media">
              <span class="reel-card__skeleton" aria-hidden="true"></span>
              <video
                src="${video.src}"
                poster="${video.poster}"
                muted
                loop
                playsinline
                preload="none"
                aria-label="${title}"
              ></video>
              <span class="reel-card__shade" aria-hidden="true"></span>
              <span class="reel-card__play" aria-hidden="true"><span></span></span>
              <span class="reel-card__label">
                <span class="reel-card__cat">${category}</span>
                <span class="reel-card__title">${title}</span>
              </span>
            </span>
          </button>
        </article>
      `;
    })
    .join('');
```

Añade el import al inicio:

```js
import { bindAttr, bindText, t } from '../i18n/index.js';
```

- [ ] **Step 2: Enlaza los textos de cada tarjeta después de crear el DOM**

Después de `const videos = [...rail.querySelectorAll('video')];`, añade:

```js
  cards.forEach((card, index) => {
    const { id } = verticalVideos[index];
    const button = card.querySelector('.reel-card__btn');
    const video = card.querySelector('video');
    const category = card.querySelector('.reel-card__cat');
    const title = card.querySelector('.reel-card__title');

    bindAttr(button, 'aria-label', 'reels.open', () => ({
      title: t(`reels.items.${id}.title`),
    }));
    bindAttr(video, 'aria-label', `reels.items.${id}.title`);
    bindText(category, `reels.items.${id}.category`);
    bindText(title, `reels.items.${id}.title`);
  });
```

No uses `rail.innerHTML = ...` al cambiar de idioma: los `<video>` se recrearían y se perdería la reproducción.

- [ ] **Step 3: Actualiza el caption del modal con un enlace, no con texto fijo**

Sustituye el bloque de `open()` que asigna el caption por:

```js
  let activeIndex = -1;

  const open = (index) => {
    const video = verticalVideos[index];
    if (!video) return;

    activeIndex = index;
    pauseAll();

    player.src = video.src;
    player.poster = video.poster;
    player.muted = true;

    if (caption) {
      bindText(caption, 'reels.caption', () => ({
        category: t(`reels.items.${video.id}.category`),
        title: t(`reels.items.${video.id}.title`),
      }));
    }

    if (!modal.open) modal.showModal();
    stopScroll();

    player.load();
    const play = player.play();
    if (play) play.catch(() => {});
  };
```

`activeIndex` puede quedar con el último valor al cerrar; no lo reinicies a `-1` o el enlace del caption intentaría leer un video inexistente en el siguiente cambio de idioma.

- [ ] **Step 4: Verifica que el video no se recarga al cambiar de idioma**

En Playwright:

1. Abre un reel y deja que reproduzca.
2. Guarda `player.currentTime` y `player.src`.
3. Cambia a PT.
4. Comprueba que `player.src` es el mismo, que `player.paused` sigue en `false` y que el caption está en portugués.
5. Comprueba que la tarjeta de fondo conserva el mismo `<video>` (`isSameNode` antes/después).

Código:

```js
const player = document.getElementById('video-modal-player');
({
  src: player.src,
  paused: player.paused,
  caption: document.getElementById('video-modal-caption')?.textContent,
  readyState: player.readyState,
})
```

Expected: `src` y `readyState` no bajan, `paused: false`, caption traducido.

- [ ] **Step 5: Checkpoint**

Run: `npm test`
Expected: PASS.

---

### Task 9: Servicios traducidos sin re-renderizar medios

**Files:**
- Modify: `js/modules/services.js`

**Interfaces:**
- Consumes: `t`, `bindAll`, `bindText`, `bindAttr`; `services` con `id`, `tagCount`, `media` (el `alt` vive en el diccionario y el campo antiguo se ignora hasta la Tarea 13.5).
- Produces: lista enlazada, etiqueta de vista previa y alts de medios actualizados; rotación y videos intactos.

- [ ] **Step 1: Genera la lista con claves i18n**

Añade el import:

```js
import { bindAll, bindAttr, bindText, t } from '../i18n/index.js';
```

Sustituye `list.innerHTML = ...` por:

```js
  list.innerHTML = services
    .map((service, index) => {
      const title = t(`services.items.${service.id}.title`);
      const description = t(`services.items.${service.id}.description`);
      const tags = Array.from({ length: service.tagCount }, (_, tagIndex) => {
        const key = `services.items.${service.id}.tags.${tagIndex}`;
        return `<span class="service__tag" data-i18n="${key}">${t(key)}</span>`;
      }).join('');

      return `
        <article class="service" tabindex="0" data-index="${index}" data-service-id="${service.id}">
          <span class="service__number">${service.number}</span>
          <div class="service__main">
            <h3 class="service__title" data-i18n="services.items.${service.id}.title">${title}</h3>
            <div class="service__tags">${tags}</div>
          </div>
          <p class="service__desc" data-i18n="services.items.${service.id}.description">${description}</p>
        </article>
      `;
    })
    .join('');

  bindAll(list);
```

- [ ] **Step 2: Enlaza los alts de los medios**

Sustituye `const mediaNodes = services.map(...)` por:

```js
  const mediaNodes = services.map((service) =>
    service.media.map((item, mediaIndex) => {
      let node;

      if (item.type === 'video') {
        node = document.createElement('video');
        node.muted = true;
        node.loop = true;
        node.playsInline = true;
        node.preload = 'none';
        node.poster = item.poster;
        node.src = item.src;
        node.setAttribute('muted', '');
        node.setAttribute('playsinline', '');
        node.setAttribute('disablepictureinpicture', '');
        bindAttr(
          node,
          'aria-label',
          `services.items.${service.id}.media.${mediaIndex}`
        );
      } else {
        node = document.createElement('img');
        node.loading = 'lazy';
        node.decoding = 'async';
        bindAttr(node, 'alt', `services.items.${service.id}.media.${mediaIndex}`);
        node.addEventListener(
          'error',
          () => {
            if (item.fallback && node.src !== item.fallback) node.src = item.fallback;
          },
          { once: true }
        );
        node.src = item.src;
      }

      node.classList.add('services-preview__media-item');
      previewInner.append(node);
      return node;
    })
  );
```

- [ ] **Step 3: Enlaza la etiqueta de la vista previa**

En `show(serviceIndex)`, sustituye:

```js
    if (previewLabel) {
      previewLabel.textContent = services[serviceIndex].short ?? services[serviceIndex].title;
    }
```

por:

```js
    if (previewLabel) {
      bindText(
        previewLabel,
        `services.items.${services[serviceIndex].id}.short`
      );
    }
```

- [ ] **Step 4: Verifica que los medios no se recrean**

En Playwright, con viewport 1280×900 (hover disponible):

1. Pasa el cursor por el servicio 03 y espera a ver un video.
2. Guarda la referencia `document.querySelector('#services-preview-inner video')`.
3. Cambia a EN.
4. Comprueba que el mismo nodo sigue en el DOM, que su `src` no cambió y que la etiqueta de vista previa está en inglés.
5. Comprueba que los `alt` de las imágenes y el `aria-label` de los videos están traducidos.

Código:

```js
({
  videoSrc: document.querySelector('#services-preview-inner video')?.src,
  preview: document.getElementById('services-preview-label')?.textContent,
  firstAlt: document.querySelector('#services-preview-inner img')?.alt,
})
```

Expected: `videoSrc` idéntico antes y después; `preview` traducido.

- [ ] **Step 5: Checkpoint**

Run: `npm test`
Expected: PASS.

---

### Task 10: Casos destacados traducidos

**Files:**
- Modify: `js/modules/cases.js`

**Interfaces:**
- Consumes: `t`, `bindAll`, `bindText`, `bindAttr`; `bestWorks` con `id`.
- Produces: títulos, descripciones, tags, cliente, categoría, “Caso N” y alt traducidos.

- [ ] **Step 1: Añade el import y reescribe el markup**

Añade:

```js
import { bindAll, bindAttr, bindText, t } from '../i18n/index.js';
```

Sustituye `container.innerHTML = bestWorks.map(...)` por:

```js
  container.innerHTML = bestWorks
    .map((work, index) => {
      const id = work.id;
      const title = t(`best.items.${id}.title`);
      const category = t(`best.items.${id}.category`);
      const client = t(`best.items.${id}.client`);
      const description = t(`best.items.${id}.description`);
      const alt = t('best.imageAlt', { title, category });
      const caseLabel = t('best.caseLabel', {
        number: String(index + 1).padStart(2, '0'),
      });
      const tags = [0, 1, 2]
        .map((tagIndex) => {
          const key = `best.items.${id}.tags.${tagIndex}`;
          return `<span data-i18n="${key}">${t(key)}</span>`;
        })
        .join('');

      return `
        <article class="case" data-case-id="${id}">
          <div class="case__inner">
            <span class="case__skeleton" aria-hidden="true"></span>
            <div class="case__media">
              <picture>
                <source
                  type="image/avif"
                  srcset="${getWorkImage(work.slug, 1000, 'avif')} 1000w, ${getWorkImage(work.slug, 1600, 'avif')} 1600w"
                  sizes="100vw"
                />
                <img
                  src="${getWorkImage(work.slug, 1600)}"
                  srcset="${getWorkImage(work.slug, 1000)} 1000w, ${getWorkImage(work.slug, 1600)} 1600w"
                  sizes="100vw"
                  alt="${alt}"
                  loading="${index < 2 ? 'eager' : 'lazy'}"
                  decoding="async"
                />
              </picture>
            </div>
            <div class="case__content">
              <div>
                <span class="case__index">${caseLabel}</span>
                <h3 class="case__title" data-i18n="best.items.${id}.title">${title}</h3>
                <p class="case__desc" data-i18n="best.items.${id}.description">${description}</p>
                <div class="case__tags">${tags}</div>
              </div>
              <div class="case__meta">
                <span><strong data-i18n="best.items.${id}.category">${category}</strong></span>
                <span data-i18n="best.items.${id}.client">${client}</span>
                <span>${work.year}</span>
              </div>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
```

- [ ] **Step 2: Enlaza “Caso N” y el alt compuesto**

Después de `container.innerHTML = ...`, antes de `container.querySelectorAll('.case').forEach(...)`, añade:

```js
  bindAll(container);

  container.querySelectorAll('.case').forEach((card, index) => {
    const work = bestWorks[index];
    if (!work) return;

    bindText(card.querySelector('.case__index'), 'best.caseLabel', {
      number: String(index + 1).padStart(2, '0'),
    });

    bindAttr(
      card.querySelector('img'),
      'alt',
      'best.imageAlt',
      () => ({
        title: t(`best.items.${work.id}.title`),
        category: t(`best.items.${work.id}.category`),
      })
    );
  });
```

- [ ] **Step 3: Verifica los 8 casos**

Con `?lang=pt`, evalúa:

```js
[...document.querySelectorAll('#best-works .case')].map((card) => ({
  id: card.dataset.caseId,
  index: card.querySelector('.case__index')?.textContent,
  title: card.querySelector('.case__title')?.textContent,
  category: card.querySelector('.case__meta strong')?.textContent,
  alt: card.querySelector('img')?.alt,
  tags: [...card.querySelectorAll('.case__tags span')].map((tag) => tag.textContent),
}))
```

Expected: 8 elementos, `index` como `Caso 01` / `Case 01` / `Caso 01`, títulos y tags en portugués, sin español residual salvo nombres propios.

- [ ] **Step 4: Checkpoint**

Run: `npm test`
Expected: PASS.

---

### Task 11: Skills traducidas y medidores accesibles

**Files:**
- Modify: `js/modules/skills.js`

**Interfaces:**
- Consumes: `t`, `bindAll`, `bindAttr`; datos con `rank`, `areaKey`, `nameKey`.
- Produces: niveles, áreas, nombres traducibles, soft skills y `aria-label` de medidores.

- [ ] **Step 1: Sustituye el mapa de rangos y añade el import**

Cambia:

```js
import { tools, aiTools, softSkills } from '../data/skills.js';
import { prefersReducedMotion } from './scroll.js';

const RANKS = { 'Básico': 1, 'Intermedio': 2, 'Avanzado': 3 };
```

por:

```js
import { tools, aiTools, softSkills } from '../data/skills.js';
import { bindAll, bindAttr, t } from '../i18n/index.js';
import { prefersReducedMotion } from './scroll.js';

const LEVEL_KEY = { 1: 'basic', 2: 'intermediate', 3: 'advanced' };
const levelKey = (rank) => LEVEL_KEY[rank] ?? 'basic';
```

- [ ] **Step 2: Genera las herramientas**

Sustituye el bloque `grid.innerHTML = tools...` por:

```js
  if (grid) {
    grid.innerHTML = tools
      .map((tool) => {
        const level = levelKey(tool.rank);
        const levelLabel = t(`skills.levels.${level}`);

        return `
          <article class="tool" data-tool-id="${tool.id}">
            <div class="tool__head">
              <h3 class="tool__name">${tool.name}</h3>
              <span class="tool__state" data-i18n="skills.levels.${level}">${levelLabel}</span>
            </div>
            <p class="tool__area" data-i18n="skills.tools.${tool.areaKey}.area">${t(`skills.tools.${tool.areaKey}.area`)}</p>
            <div class="tool__meter" data-rank="${tool.rank}" data-level="${level}" role="img" aria-label="${t('skills.meterAria', { level: levelLabel })}">
              ${segments()}
            </div>
          </article>
        `;
      })
      .join('');

    bindAll(grid);
  }
```

- [ ] **Step 3: Genera las herramientas de IA**

Sustituye el bloque `aiList.innerHTML = aiTools...` por:

```js
  if (aiList) {
    aiList.innerHTML = aiTools
      .map((tool) => {
        const level = levelKey(tool.rank);
        const levelLabel = t(`skills.levels.${level}`);
        const name = tool.nameKey
          ? `<span class="ai-tool__name" data-i18n="skills.ai.${tool.nameKey}.name">${t(`skills.ai.${tool.nameKey}.name`)}</span>`
          : `<span class="ai-tool__name">${tool.name}</span>`;

        return `
          <li class="ai-tool" data-tool-id="${tool.id}">
            ${name}
            <span class="ai-tool__state" data-i18n="skills.levels.${level}">${levelLabel}</span>
            <span class="ai-tool__meter" data-rank="${tool.rank}" data-level="${level}" role="img" aria-label="${t('skills.meterAria', { level: levelLabel })}">
              ${segments()}
            </span>
          </li>
        `;
      })
      .join('');

    bindAll(aiList);
  }
```

- [ ] **Step 4: Genera las soft skills por clave**

Sustituye el bloque `soft.innerHTML = softSkills...` por:

```js
  if (soft) {
    soft.innerHTML = softSkills
      .map(
        (skillKey, index) => `
          <li class="soft__item" data-skill-id="${skillKey}">
            <span class="soft__num">${String(index + 1).padStart(2, '0')}</span>
            <span class="soft__name" data-i18n="skills.soft.${skillKey}">${t(`skills.soft.${skillKey}`)}</span>
          </li>
        `
      )
      .join('');

    bindAll(soft);
  }
```

- [ ] **Step 5: Enlaza el aria-label de los medidores**

Después de los tres bloques de render, antes de `const meters = ...`, añade:

```js
  document
    .querySelectorAll('.tool__meter, .ai-tool__meter')
    .forEach((meter) => {
      const level = meter.dataset.level;
      bindAttr(meter, 'aria-label', 'skills.meterAria', () => ({
        level: t(`skills.levels.${level}`),
      }));
    });
```

- [ ] **Step 6: Verifica niveles y medidores**

Con `?lang=en`, evalúa:

```js
({
  set: document.querySelector('.tool__state')?.textContent,
  area: document.querySelector('.tool__area')?.textContent,
  soft: document.querySelector('.soft__name')?.textContent,
  meters: [...document.querySelectorAll('.tool__meter')].map((meter) => meter.getAttribute('aria-label')),
})
```

Expected: `set: 'Intermediate'` (Photoshop), `area: 'Retouching and compositing'`, soft skill en inglés, `meters` con `Level Intermediate` y sin texto en español.

- [ ] **Step 7: Checkpoint**

Run: `npm test`
Expected: PASS.

---

### Task 12: Sobre mí, estadísticas y pilares

**Files:**
- Modify: `js/modules/about.js`

**Interfaces:**
- Consumes: `t`, `bindAll`; `site.stats` con `id`; `site.about` deja de usarse en este módulo (se elimina del dato en la Tarea 13.5).
- Produces: párrafos, labels de estadísticas y pilares enlazados; contadores intactos.

- [ ] **Step 1: Elimina el uso de `site.about` y el párrafo lead**

Añade el import:

```js
import { bindAll, t } from '../i18n/index.js';
```

Sustituye el inicio de `initAbout()`:

```js
  const lead = document.getElementById('about-lead');
  const text = document.getElementById('about-text');
```

por:

```js
  document.getElementById('about-lead')?.remove();
  const text = document.getElementById('about-text');
```

- [ ] **Step 2: Genera los párrafos con claves**

Sustituye:

```js
  if (text) {
    text.innerHTML = site.about.body.map((paragraph) => `<p>${paragraph}</p>`).join('');
  }
```

por:

```js
  if (text) {
    text.innerHTML = t('about.paragraphs')
      .map(
        (_, index) =>
          `<p data-i18n="about.paragraphs.${index}">${t(`about.paragraphs.${index}`)}</p>`
      )
      .join('');

    bindAll(text);
  }
```

- [ ] **Step 3: Genera las estadísticas con labels enlazados**

Sustituye:

```js
            <p class="stat__label">${stat.label}</p>
```

por:

```js
            <p class="stat__label" data-i18n="about.stats.${stat.id}">${t(`about.stats.${stat.id}`)}</p>
```

Después de `stats.innerHTML = ...`, añade `bindAll(stats);` antes de `animateStats(stats);`.

- [ ] **Step 4: Genera los pilares con claves**

Sustituye el bloque `pillars.innerHTML = site.about.pillars...` por:

```js
  if (pillars) {
    const keys = ['editorial', 'process', 'punctual'];

    pillars.innerHTML = keys
      .map(
        (key) => `
          <li class="pillar" data-pillar="${key}">
            <h3 class="pillar__title" data-i18n="about.pillars.${key}.title">${t(`about.pillars.${key}.title`)}</h3>
            <p class="pillar__text" data-i18n="about.pillars.${key}.text">${t(`about.pillars.${key}.text`)}</p>
          </li>
        `
      )
      .join('');

    bindAll(pillars);
  }
```

- [ ] **Step 5: Verifica que los contadores no se reinician**

Con Playwright, baja hasta “Sobre mí”, espera a que los contadores lleguen a `5+`, `50+`, `50+`, cambia a EN y comprueba que los números siguen iguales y solo cambian los labels.

```js
({
  values: [...document.querySelectorAll('.stat__value')].map((el) => el.textContent),
  labels: [...document.querySelectorAll('.stat__label')].map((el) => el.textContent),
  paragraphs: document.querySelectorAll('#about-text p').length,
  pillars: [...document.querySelectorAll('.pillar__title')].map((el) => el.textContent),
})
```

Expected: valores intactos; labels y pilares en inglés; 4 párrafos.

- [ ] **Step 6: Checkpoint**

Run: `npm test`
Expected: PASS.

---

### Task 13: Contacto, tarjetas, CV y footer

**Files:**
- Modify: `js/modules/contact.js`
- Modify: `js/modules/marquee.js`
- Modify: `js/modules/nav.js` (solo si no se hizo en Tarea 5)

**Interfaces:**
- Consumes: `getLanguage`, `onLanguageChange`, `t`, `bindAll`; `site.cv`/`site.cvName` como mapas.
- Produces: tarjetas enlazadas, CV del idioma activo y marquesinas traducidas.

- [ ] **Step 1: Actualiza el CV según el idioma**

En `js/modules/contact.js`, añade:

```js
import { getLanguage, onLanguageChange, t } from '../i18n/index.js';
```

Sustituye:

```js
  if (cv) {
    cv.href = site.cv;
    cv.setAttribute('download', site.cvName);
  }
```

por:

```js
  const updateCv = () => {
    if (!cv) return;
    const lang = getLanguage();
    cv.href = site.cv[lang];
    cv.setAttribute('download', site.cvName[lang]);
  };

  updateCv();
  onLanguageChange(updateCv);
```

- [ ] **Step 2: Enlaza las etiquetas de las tarjetas**

Sustituye el array `links` por:

```js
    const links = [
      {
        labelKey: 'instagram',
        value: site.instagramLabel,
        href: site.instagram,
        external: true,
      },
      {
        labelKey: 'whatsapp',
        value: site.whatsappLabel,
        href: site.whatsapp,
        external: true,
      },
      {
        labelKey: 'phone',
        value: site.phoneLabel,
        href: site.phoneHref,
        external: false,
      },
      {
        labelKey: 'gmail',
        value: site.email,
        href: `mailto:${site.email}`,
        external: false,
      },
    ];
```

Y el markup del label:

```js
              <span class="contact-card__label" data-i18n="contact.cards.${link.labelKey}">${t(`contact.cards.${link.labelKey}`)}</span>
```

Después de `cards.innerHTML = ...`, añade:

```js
    bindAll(cards);
```

Añade `bindAll` al import de i18n.

- [ ] **Step 3: Confirma que las escrituras antiguas siguen eliminadas**

La Tarea 4, Step 6 ya borró el bloque final que empezaba en:

```js
  // Actualiza los textos estáticos del hero y del header con los datos reales
  document.querySelectorAll('.brand__name').forEach((el) => {
```

y terminaba en:

```js
  const footer = document.querySelector('.site-footer__inner p');
  if (footer) footer.innerHTML = `© <span id="year">${new Date().getFullYear()}</span> ${site.name}`;
```

Si por alguna razón sigue ahí, bórralo ahora y no lo sustituyas por nada. `#year` ya se actualiza unas líneas antes.

- [ ] **Step 4: Traduce las marquesinas sin re-renderizar**

Sustituye `js/modules/marquee.js` completo por:

```js
import { bindAll, t } from '../i18n/index.js';

/** Construye las cintas infinitas (hero y contacto). */
export function initMarquees() {
  const track = document.getElementById('marquee-track');
  const contactTrack = document.getElementById('contact-marquee-track');

  if (track) {
    const roles = t('marquee.roles');
    const set = [...roles, ...roles, ...roles, ...roles];
    const html = set
      .map(
        (role, index) =>
          `<span class="marquee__item" data-i18n="marquee.roles.${index % roles.length}">${role}</span>`
      )
      .join('');
    // Dos mitades idénticas => el desplazamiento al -50% es perfecto
    track.innerHTML = html + html;
    bindAll(track);
  }

  if (contactTrack) {
    const html = Array.from({ length: 6 })
      .map(
        () =>
          `<span class="marquee__item" data-i18n="contact.marquee">${t('contact.marquee')}</span>`
      )
      .join('');
    contactTrack.innerHTML = html + html;
    bindAll(contactTrack);
  }
}
```

No re-renderices en `onLanguageChange`: los `data-i18n` de cada item se actualizan en sitio y las runas pueden animarlos. La longitud de `marquee.roles` debe ser la misma en los tres idiomas; la prueba de forma lo garantiza.

- [ ] **Step 5: Verifica CV y tarjetas en los tres idiomas**

Con Playwright, alterna ES → EN → PT y evalúa:

```js
({
  lang: document.documentElement.lang,
  cvHref: document.getElementById('cv-button')?.getAttribute('href'),
  cvDownload: document.getElementById('cv-button')?.getAttribute('download'),
  cards: [...document.querySelectorAll('.contact-card__label')].map((el) => el.textContent),
  marquee: document.querySelector('#contact-marquee-track .marquee__item')?.textContent,
  footer: document.querySelector('.site-footer__mid')?.textContent,
})
```

Expected:

- ES: `/cv/CV-DIEGOTVISUALS.pdf`, `CV-DIEGOTVISUALS.pdf`, `Teléfono`, `Hablemos`, `Fotografía · Video · Diseño`.
- EN: `/cv/CV-DIEGOTVISUALS-EN.pdf`, `CV-DIEGOTVISUALS-EN.pdf`, `Phone`, `Let's talk`, `Photography · Video · Design`.
- PT: `/cv/CV-DIEGOTVISUALS-PT.pdf`, `CV-DIEGOTVISUALS-PT.pdf`, `Telefone`, `Vamos conversar`, `Fotografia · Vídeo · Design`.

- [ ] **Step 6: Checkpoint**

Run: `npm test`
Expected: PASS. Los PDFs EN/PT todavía pueden no existir; esta tarea solo verifica las rutas. Se crean en la Tarea 16.

---

### Task 13.5: Limpieza de los campos de texto antiguos

**Files:**
- Modify: `js/data/works.js`
- Modify: `js/data/services.js`
- Modify: `js/data/best-works.js`
- Modify: `js/data/skills.js`
- Modify: `js/data/videos.js`
- Modify: `js/data/site.js`

**Interfaces:**
- Consumes: módulos ya migrados en las Tareas 7–13.
- Produces: datos solo estructurales, sin textos duplicados; la app sigue funcionando.

- [ ] **Step 1: Limpia `works.js`**

Elimina `categories[].label` y `works[].alt`. Deja la forma final de la Tarea 3, Step 3. Comprueba que `work.js` y `lightbox.js` ya no leen esos campos:

```powershell
Select-String -Path js\modules\*.js -Pattern 'work\.alt|cat\.label'
```

Expected: sin coincidencias.

- [ ] **Step 2: Limpia `services.js`**

Elimina `title`, `short`, `description`, `tags` y los `alt` de `media`; simplifica `work()` y `service()` a la forma final de la Tarea 3, Step 4. Conserva `id`, `number`, `tagCount`, `media` y `rotate`.

- [ ] **Step 3: Limpia `best-works.js`**

Elimina `title`, `category`, `client`, `description` y `tags`; conserva `id`, `slug` y `year`.

- [ ] **Step 4: Limpia `skills.js`**

Elimina `level` y `area` de `tools`; elimina `level` de `aiTools`; deja `imagegen` con `nameKey` y sin `name`. Conserva los nombres de marca de las demás herramientas. `softSkills` ya es `string[]`.

- [ ] **Step 5: Limpia `videos.js`**

Elimina `title` y `category`; conserva `id`, `src` y `poster`.

- [ ] **Step 6: Limpia `site.js`**

Elimina `roles`, `about` y `stats[].label`. Conserva `cv`/`cvName` como mapas y el resto de datos de contacto.

- [ ] **Step 7: Verifica que no quedan lecturas de campos eliminados**

```powershell
Get-ChildItem js -Recurse -Filter *.js |
  Select-String -Pattern 'site\.roles|site\.about|stat\.label|\.level\b|tool\.area\b|service\.tags|work\.tags|video\.title|video\.category'
```

Expected: sin coincidencias en módulos; solo pueden aparecer en `js/i18n/*.js` si son claves de diccionario, que no es el caso.

- [ ] **Step 8: Arranca la app y comprueba que no hay errores**

Run: `npm run dev`

Expected: la consola no muestra errores; galería, reels, servicios, casos, skills, “Sobre mí” y contacto se renderizan; el selector de idioma sigue funcionando. Si algo falla, es una lectura antigua que debes migrar antes de continuar.

- [ ] **Step 9: Checkpoint**

Run: `npm test`
Expected: PASS.

---

### Task 14: Motor de runas

**Files:**
- Create: `tests/rune.test.js`
- Modify: `js/i18n/rune.js` (reemplaza el stub de Tarea 4)

**Interfaces:**
- Consumes: elementos HTML devueltos por `applyTranslations()`.
- Produces: `RUNES`, `runeFor(char)`, `scrambleText(text)`, `runRuneTransition(elements) => Promise<void>`, `cancelRuneTransition() => void`.

- [ ] **Step 1: Escribe las pruebas puras que fallan**

Crea `tests/rune.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { RUNES, runeFor, scrambleText } from '../js/i18n/rune.js';

test('RUNES contiene Elder Futhark', () => {
  assert.equal(typeof RUNES, 'string');
  assert.ok(RUNES.length >= 24);
  assert.match(RUNES, /^[\u16A0-\u16FF]+$/u);
});

test('runeFor devuelve un rune del bloque Unicode', () => {
  assert.match(runeFor('a'), /^[\u16A0-\u16FF]$/u);
});

test('scrambleText conserva longitud, espacios y puntuación', () => {
  const input = 'Hola, mundo 2026!';
  const output = scrambleText(input);

  assert.equal([...output].length, [...input].length);
  assert.equal(output[4], ',');
  assert.equal(output[5], ' ');
  assert.equal(output[11], ' ');
  assert.equal(output[16], '!');
});

test('scrambleText solo convierte letras y dígitos', () => {
  const input = 'A 1!';
  const output = [...scrambleText(input)];

  assert.match(output[0], /[\u16A0-\u16FF]/u);
  assert.equal(output[1], ' ');
  assert.match(output[2], /[\u16A0-\u16FF]/u);
  assert.equal(output[3], '!');
});
```

- [ ] **Step 2: Ejecuta y confirma que falla**

Run: `npm test`
Expected: FAIL porque el stub no exporta `runeFor` ni `scrambleText`, o porque `RUNES` no está implementado.

- [ ] **Step 3: Implementa el motor completo**

Reemplaza `js/i18n/rune.js` por:

```js
/**
 * Transición de runas para textos ya traducidos.
 *
 * No crea spans por carácter: guarda los nodos de texto, pinta runas en ellos
 * y los resuelve de izquierda a derecha con un único requestAnimationFrame.
 */

export const RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';

const RUNE_CHARS = Array.from(RUNES);
const ALNUM = /[\p{L}\p{N}]/u;
const FRAME_MS = 33;
const HOLD_MS = 100;
const RESOLVE_MS = 520;
const JITTER_MS = 80;
const STAGGER_MS = 18;
const MAX_STAGGER_MS = 280;

let active = null;

export function runeFor(char) {
  const code = char.codePointAt(0);
  return RUNE_CHARS[code % RUNE_CHARS.length];
}

export function scrambleText(text) {
  return Array.from(text, (char) =>
    ALNUM.test(char) ? runeFor(char) : char
  ).join('');
}

const isVisible = (el) => {
  if (!el.isConnected) return false;
  if (el.closest('[data-i18n-skip-rune]')) return false;
  if (
    document.documentElement.classList.contains('is-hero-intro') &&
    el.closest('.hero')
  ) {
    return false;
  }

  const rect = el.getBoundingClientRect();
  const vh = window.innerHeight || document.documentElement.clientHeight;
  const margin = vh * 0.08;

  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.bottom > -margin &&
    rect.top < vh + margin
  );
};

const textNodesOf = (el) => {
  const nodes = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (parent.closest('[data-i18n-skip-rune]')) return NodeFilter.FILTER_REJECT;
      if (parent.closest('script, style')) return NodeFilter.FILTER_REJECT;
      return node.nodeValue ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });

  while (walker.nextNode()) nodes.push(walker.currentNode);
  return nodes;
};

const finishRecord = (record) => {
  record.nodes.forEach(({ node, final }) => {
    if (node.nodeValue !== final) node.nodeValue = final;
  });
  record.el.classList.remove('is-runing');
  record.el.style.minHeight = record.minHeight;
  record.done = true;
};

const finishActive = () => {
  if (!active) return;

  const session = active;
  active = null;
  if (session.raf) cancelAnimationFrame(session.raf);
  session.records.forEach(finishRecord);
  session.resolve();
};

export function cancelRuneTransition() {
  finishActive();
}

function collect(elements) {
  const unique = [...new Set(elements)].filter(
    (el) => el && el.nodeType === Node.ELEMENT_NODE
  );

  // Si un elemento contiene a otro enlazado, se anima solo el contenedor:
  // así ningún nodo de texto se procesa dos veces.
  const roots = unique.filter(
    (el) => !unique.some((other) => other !== el && other.contains(el))
  );

  const records = [];
  let order = 0;

  roots.forEach((el) => {
    if (!isVisible(el)) return;

    const nodes = textNodesOf(el)
      .map((node) => {
        const final = node.nodeValue;
        return { node, final, chars: Array.from(final) };
      })
      .filter((record) => record.chars.length > 0);

    if (!nodes.length) return;

    const height = el.getBoundingClientRect().height;
    const delay = Math.min(MAX_STAGGER_MS, order * STAGGER_MS);
    const minHeight = el.style.minHeight;

    if (height) el.style.minHeight = `${height}px`;
    el.classList.add('is-runing');

    records.push({ el, nodes, delay, minHeight, done: false });
    order += 1;
  });

  return records;
}

export function runRuneTransition(elements) {
  finishActive();

  const records = collect(elements);
  if (!records.length) return Promise.resolve();

  return new Promise((resolve) => {
    const started = performance.now();

    records.forEach((record) => {
      const total = record.nodes.reduce(
        (sum, node) => sum + node.chars.length,
        0
      );
      let cursor = 0;
      let end = 0;

      record.nodes.forEach((node) => {
        node.settles = node.chars.map(() => {
          const position = total <= 1 ? 1 : cursor / (total - 1);
          cursor += 1;
          const settle =
            record.delay +
            HOLD_MS +
            position * RESOLVE_MS +
            Math.random() * JITTER_MS;
          end = Math.max(end, settle);
          return settle;
        });
      });

      record.end = end;
    });

    const session = { records, raf: 0, resolve };
    active = session;

    let lastPaint = 0;

    const paint = (now) => {
      if (active !== session) return;

      const elapsed = now - started;
      let pending = false;

      session.records.forEach((record) => {
        if (record.done) return;

        if (
          !record.el.isConnected ||
          elapsed >= record.end ||
          !isVisible(record.el)
        ) {
          finishRecord(record);
          return;
        }

        record.nodes.forEach((node) => {
          let value = '';

          node.chars.forEach((char, index) => {
            value +=
              elapsed >= node.settles[index] || !ALNUM.test(char)
                ? char
                : runeFor(char);
          });

          if (node.node.nodeValue !== value) node.node.nodeValue = value;
        });

        pending = true;
      });

      if (pending) return;

      active = null;
      if (session.raf) cancelAnimationFrame(session.raf);
      session.resolve();
    };

    const frame = (now) => {
      if (active !== session) return;

      if (now - lastPaint >= FRAME_MS - 1) {
        lastPaint = now;
        paint(now);
      }

      if (active === session) session.raf = requestAnimationFrame(frame);
    };

    session.raf = requestAnimationFrame(frame);
  });
}
```

- [ ] **Step 4: Ejecuta las pruebas y confirma que pasan**

Run: `npm test`
Expected: PASS. Las pruebas de runas no tocan el DOM: solo verifican el mapeo y la conservación de signos.

- [ ] **Step 5: Verifica el efecto en el navegador**

Con `?lang=en`, baja a la sección de trabajo y cambia a PT. Durante la transición, evalúa:

```js
({
  runing: document.querySelectorAll('.is-runing').length,
  runicText: [...document.querySelectorAll('.is-runing')]
    .map((el) => el.textContent)
    .join('')
    .match(/[\u16A0-\u16FF]/g)?.length ?? 0,
  tinted: getComputedStyle(document.querySelector('.is-runing') ?? document.body).color,
})
```

Expected: `runing` mayor que 0; `runicText` mayor que 0; color dorado `rgb(232, 194, 122)` mientras dura. Al terminar (~1.2 s), `document.querySelectorAll('.is-runing').length === 0` y los textos coinciden con `t()`.

- [ ] **Step 6: Checkpoint**

Run: `npm test`
Expected: PASS. Si los glifos se ven como cuadros en la captura, añade un subset WOFF2 de Noto Sans Runic en `assets/fonts/` y declara `@font-face` con `font-family: 'DGV Runic'`; actualiza el fallback de `.is-runing` a `'DGV Runic', 'Segoe UI Historic', 'Noto Sans Runic', var(--font-body)`. Verifica de nuevo antes de continuar.

---

### Task 15: Handshake con la intro del hero

**Files:**
- Modify: `js/modules/hero.js`

**Interfaces:**
- Consumes: `prefersReducedMotion`; motor de runas que ignora `.hero` mientras `is-hero-intro` está activo.
- Produces: clase `is-hero-intro` y evento `dgv:heroready`.

- [ ] **Step 1: Declara el final de la intro**

Dentro de `initHero()`, después de obtener `hero`, añade:

```js
  document.documentElement.classList.add('is-hero-intro');

  const markHeroReady = () => {
    document.documentElement.classList.remove('is-hero-intro');
    window.dispatchEvent(new CustomEvent('dgv:heroready'));
  };
```

- [ ] **Step 2: Marca el final en reduced-motion**

Sustituye:

```js
  if (prefersReducedMotion) {
    startSync();
    return;
  }
```

por:

```js
  if (prefersReducedMotion) {
    markHeroReady();
    startSync();
    return;
  }
```

- [ ] **Step 3: Marca el final al terminar la timeline**

Sustituye el `onComplete: startSync` de la timeline por:

```js
    onComplete: () => {
      markHeroReady();
      startSync();
    },
```

El resto de la timeline no cambia: título, retrato, glow, metas y spotlight siguen exactamente igual.

- [ ] **Step 4: Verifica el cambio rápido durante la intro**

En Playwright, con `prefers-reduced-motion: no-preference`:

1. Carga `/?lang=es` y, sin esperar a que termine la intro, haz clic en EN y luego en PT.
2. Comprueba que `document.documentElement.classList.contains('is-hero-intro')` es `true` al principio y `false` al final.
3. Comprueba que el título del hero termina siendo `MI` / `PORTFOLIO` en inglés o `MEU` / `PORTFÓLIO` en portugués, sin runas residuales.
4. Comprueba que no hay `.is-runing` colgando y que el evento `dgv:heroready` se disparó una vez.

```js
let ready = 0;
window.addEventListener('dgv:heroready', () => { ready += 1; }, { once: true });
({
  intro: document.documentElement.classList.contains('is-hero-intro'),
  runing: document.querySelectorAll('.is-runing').length,
  title: document.querySelector('.hero__line--big')?.textContent,
})
```

Expected: tras la intro, `intro: false`, `runing: 0`, título en el último idioma elegido.

- [ ] **Step 5: Checkpoint**

Run: `npm test`
Expected: PASS.

---

### Task 16: CV en inglés y portugués

**Files:**
- Create: `docs/cv-template-en.html`
- Create: `docs/cv-template-pt.html`
- Create: `assets/cv/CV-DIEGOTVISUALS-EN.pdf`
- Create: `assets/cv/CV-DIEGOTVISUALS-PT.pdf`

**Interfaces:**
- Consumes: `docs/cv-template.html`, datos de contacto y trayectoria existentes.
- Produces: dos plantillas y dos PDFs de una página; `site.cv` ya apunta a ellos desde la Tarea 3.

- [ ] **Step 1: Duplica la plantilla base**

En PowerShell, desde la raíz del proyecto:

```powershell
Copy-Item docs/cv-template.html docs/cv-template-en.html
Copy-Item docs/cv-template.html docs/cv-template-pt.html
```

No cambies el CSS, el tamaño A4, las fuentes ni la estructura. Solo el idioma, el `<head>` y los textos del `<body>`.

- [ ] **Step 2: Traduce el `<head>` y el cuerpo inglés**

En `docs/cv-template-en.html`:

```html
<html lang="en">
```

```html
<meta
  name="description"
  content="Resume of Diego Torrealba: photographer, video editor and graphic designer in Valencia, Venezuela."
/>
<title>CV — Diego Torrealba</title>
```

Sustituye el contenido interno de `<div class="page">` (desde `<div class="topbar">` hasta el cierre de `</footer>`) por:

```html
      <div class="topbar">
        <span>Resume</span>
        <span>Valencia, Venezuela — 2026</span>
      </div>

      <header class="head">
        <div class="head__id">
          <p class="role">Photographer · Video editor · Graphic designer</p>
          <h1>Diego<br /><em>Torrealba</em></h1>
          <div class="brandline">
            <strong>DIEGOTVISUALS</strong>
            <span>Available for projects</span>
          </div>
          <p class="contact">
            <a href="mailto:diegotvisuals@gmail.com">diegotvisuals@gmail.com</a>
            <span class="sep">·</span>
            <a href="tel:+584244308107">+58 424 430 8107</a>
            <span class="sep">·</span>
            <span>@diegot_visuals</span>
          </p>
        </div>

        <figure class="photo">
          <figcaption>Diego Torrealba / CV 2026</figcaption>
          <img src="../assets/img/portrait-1500.webp" alt="Portrait of Diego Torrealba" />
        </figure>
      </header>

      <div class="stats">
        <div class="stat"><strong>5+</strong><span>Years of experience</span></div>
        <div class="stat"><strong>50+</strong><span>Projects delivered</span></div>
        <div class="stat"><strong>50+</strong><span>Satisfied clients</span></div>
        <p class="stats__note">
          I work with brands, families and artists in Venezuela and abroad.
        </p>
      </div>

      <main class="body">
        <div class="col col--main">
          <section class="section">
            <h2><span class="num">01</span> Profile</h2>
            <p class="profile">
              I am a photographer, video editor and graphic designer. Since 2021
              I have worked with brands, families and artists on more than 50
              projects: weddings, concerts, sports events, portraits and product
              campaigns. I handle the whole process, from the idea and the shoot
              to editing, color and final delivery. I like natural light, clean
              framing and speaking clearly with the client.
            </p>
          </section>

          <section class="section">
            <h2><span class="num">02</span> Experience</h2>

            <article class="job">
              <div class="job__head">
                <h3>Freelance photographer and editor</h3>
                <span class="job__date">2021 — present</span>
              </div>
              <p class="job__place">Own projects and client work · Valencia, Venezuela</p>
              <ul>
                <li>
                  I have covered weddings, concerts, sports events, portraits and
                  product campaigns for clients in different cities across the country.
                </li>
                <li>
                  I handle the shoot, photo selection, retouching, color correction
                  and high-resolution delivery, with versions for social media and print.
                </li>
                <li>
                  I work with Lightroom, Premiere Pro, Photoshop, CapCut and DaVinci
                  Resolve; I also create design pieces for social media and brands.
                </li>
              </ul>
            </article>

            <article class="job">
              <div class="job__head">
                <h3>Customer service and sales promoter</h3>
                <span class="job__date">Previous experience</span>
              </div>
              <p class="job__place">Valencia, Venezuela</p>
              <ul>
                <li>
                  I advised customers on products, answered questions and supported
                  the purchase through to closing.
                </li>
                <li>
                  That experience taught me to listen, explain clearly and keep a
                  close relationship with people under pressure.
                </li>
              </ul>
            </article>
          </section>

          <section class="section">
            <h2><span class="num">03</span> Education</h2>
            <div class="edu">
              <h3>IUTEPAL — Computer Science</h3>
              <p>4th semester in progress.</p>
              <p class="muted">Valencia, Venezuela</p>
            </div>
            <div class="edu">
              <h3>Certification in audiovisual production</h3>
              <p>Lighting, photography, public speaking and work behind the camera.</p>
            </div>
          </section>
        </div>

        <aside class="col col--side">
          <section class="section">
            <h2><span class="num">04</span> What I do</h2>
            <ul class="services">
              <li>
                <span class="n">01</span>
                <div>
                  <strong>Portrait and fashion</strong>
                  <p>Studio or outdoor sessions with posing direction and lighting.</p>
                </div>
              </li>
              <li>
                <span class="n">02</span>
                <div>
                  <strong>Weddings and events</strong>
                  <p>Ceremony, reception and couple portraits, with an edited selection.</p>
                </div>
              </li>
              <li>
                <span class="n">03</span>
                <div>
                  <strong>Video and reels</strong>
                  <p>Editing, color, sound and subtitles for social media or long-form.</p>
                </div>
              </li>
              <li>
                <span class="n">04</span>
                <div>
                  <strong>Design and branding</strong>
                  <p>Visual identity, social media assets, flyers and print.</p>
                </div>
              </li>
              <li>
                <span class="n">05</span>
                <div>
                  <strong>Filmmaking</strong>
                  <p>Idea, visual script, shoot and editing for brands and artists.</p>
                </div>
              </li>
            </ul>
          </section>

          <section class="section">
            <h2><span class="num">05</span> Tools</h2>
            <ul class="tools">
              <li>
                <span>Lightroom</span>
                <span class="lvl"><span class="dots"><i class="on"></i><i class="on"></i><i class="on"></i></span>Advanced</span>
              </li>
              <li>
                <span>CapCut</span>
                <span class="lvl"><span class="dots"><i class="on"></i><i class="on"></i><i class="on"></i></span>Advanced</span>
              </li>
              <li>
                <span>Premiere Pro</span>
                <span class="lvl"><span class="dots"><i class="on"></i><i class="on"></i><i></i></span>Intermediate</span>
              </li>
              <li>
                <span>Photoshop</span>
                <span class="lvl"><span class="dots"><i class="on"></i><i class="on"></i><i></i></span>Intermediate</span>
              </li>
              <li>
                <span>Illustrator</span>
                <span class="lvl"><span class="dots"><i class="on"></i><i class="on"></i><i></i></span>Intermediate</span>
              </li>
              <li>
                <span>DaVinci Resolve</span>
                <span class="lvl"><span class="dots"><i class="on"></i><i></i><i></i></span>Basic</span>
              </li>
              <li>
                <span>After Effects</span>
                <span class="lvl"><span class="dots"><i class="on"></i><i></i><i></i></span>Basic</span>
              </li>
            </ul>
          </section>

          <section class="section">
            <h2><span class="num">06</span> How I work</h2>
            <ul class="ways">
              <li>I speak clearly with the client and keep the relationship close.</li>
              <li>I meet the delivery dates we agree on.</li>
              <li>I adapt to long events and last-minute changes.</li>
              <li>I take care of the details in selection and final editing.</li>
            </ul>
          </section>
        </aside>
      </main>

      <footer class="footer">
        <strong>DIEGOTVISUALS — CV 2026</strong>
        <span class="footer__right">
          diegotvisuals@gmail.com · +58 424 430 8107 · @diegot_visuals
        </span>
      </footer>
```

- [ ] **Step 3: Traduce el `<head>` y el cuerpo portugués**

En `docs/cv-template-pt.html`:

```html
<html lang="pt-BR">
```

```html
<meta
  name="description"
  content="Currículo de Diego Torrealba: fotógrafo, editor de vídeo e designer gráfico em Valencia, Venezuela."
/>
<title>CV — Diego Torrealba</title>
```

Sustituye el contenido interno de `<div class="page">` (desde `<div class="topbar">` hasta `</footer>`) por:

```html
      <div class="topbar">
        <span>Currículo</span>
        <span>Valencia, Venezuela — 2026</span>
      </div>

      <header class="head">
        <div class="head__id">
          <p class="role">Fotógrafo · Editor de vídeo · Designer gráfico</p>
          <h1>Diego<br /><em>Torrealba</em></h1>
          <div class="brandline">
            <strong>DIEGOTVISUALS</strong>
            <span>Disponível para projetos</span>
          </div>
          <p class="contact">
            <a href="mailto:diegotvisuals@gmail.com">diegotvisuals@gmail.com</a>
            <span class="sep">·</span>
            <a href="tel:+584244308107">+58 424 430 8107</a>
            <span class="sep">·</span>
            <span>@diegot_visuals</span>
          </p>
        </div>

        <figure class="photo">
          <figcaption>Diego Torrealba / CV 2026</figcaption>
          <img src="../assets/img/portrait-1500.webp" alt="Retrato de Diego Torrealba" />
        </figure>
      </header>

      <div class="stats">
        <div class="stat"><strong>5+</strong><span>Anos de experiência</span></div>
        <div class="stat"><strong>50+</strong><span>Projetos entregues</span></div>
        <div class="stat"><strong>50+</strong><span>Clientes satisfeitos</span></div>
        <p class="stats__note">
          Trabalho com marcas, famílias e artistas na Venezuela e no exterior.
        </p>
      </div>

      <main class="body">
        <div class="col col--main">
          <section class="section">
            <h2><span class="num">01</span> Perfil</h2>
            <p class="profile">
              Sou fotógrafo, editor de vídeo e designer gráfico. Desde 2021
              trabalho com marcas, famílias e artistas em mais de 50 projetos:
              casamentos, shows, eventos esportivos, retratos e campanhas de
              produto. Cuido de todo o processo, da ideia e da gravação à edição,
              cor e entrega final. Gosto de luz natural, enquadramentos limpos e
              de falar com clareza com o cliente.
            </p>
          </section>

          <section class="section">
            <h2><span class="num">02</span> Experiência</h2>

            <article class="job">
              <div class="job__head">
                <h3>Fotógrafo e editor autônomo</h3>
                <span class="job__date">2021 — hoje</span>
              </div>
              <p class="job__place">Projetos próprios e para clientes · Valencia, Venezuela</p>
              <ul>
                <li>
                  Cobri casamentos, shows, eventos esportivos, retratos e campanhas
                  de produto para clientes de diferentes cidades do país.
                </li>
                <li>
                  Cuido da gravação, seleção das fotos, retoque, correção de cor e
                  entrega em alta resolução, com versões para redes sociais e impressão.
                </li>
                <li>
                  Trabalho com Lightroom, Premiere Pro, Photoshop, CapCut e DaVinci
                  Resolve; também crio peças de design para redes sociais e marcas.
                </li>
              </ul>
            </article>

            <article class="job">
              <div class="job__head">
                <h3>Atendimento ao cliente e promotor de vendas</h3>
                <span class="job__date">Experiência anterior</span>
              </div>
              <p class="job__place">Valencia, Venezuela</p>
              <ul>
                <li>
                  Orientei clientes sobre os produtos, tirei dúvidas e acompanhei
                  a compra até o fechamento.
                </li>
                <li>
                  Essa experiência me ensinou a ouvir, explicar com clareza e manter
                  um atendimento próximo quando há pressão.
                </li>
              </ul>
            </article>
          </section>

          <section class="section">
            <h2><span class="num">03</span> Formação</h2>
            <div class="edu">
              <h3>IUTEPAL — Informática</h3>
              <p>4.º semestre em andamento.</p>
              <p class="muted">Valencia, Venezuela</p>
            </div>
            <div class="edu">
              <h3>Certificação em produção audiovisual</h3>
              <p>Iluminação, fotografia, oratória e trabalho por trás das câmeras.</p>
            </div>
          </section>
        </div>

        <aside class="col col--side">
          <section class="section">
            <h2><span class="num">04</span> O que faço</h2>
            <ul class="services">
              <li>
                <span class="n">01</span>
                <div>
                  <strong>Retrato e moda</strong>
                  <p>Sessões em estúdio ou externas, com direção de pose e iluminação.</p>
                </div>
              </li>
              <li>
                <span class="n">02</span>
                <div>
                  <strong>Casamentos e eventos</strong>
                  <p>Cerimônia, recepção e retratos do casal, com uma seleção editada.</p>
                </div>
              </li>
              <li>
                <span class="n">03</span>
                <div>
                  <strong>Vídeo e reels</strong>
                  <p>Montagem, cor, som e legendas para redes sociais ou formatos longos.</p>
                </div>
              </li>
              <li>
                <span class="n">04</span>
                <div>
                  <strong>Design e branding</strong>
                  <p>Identidade visual, peças para redes sociais, flyers e impressos.</p>
                </div>
              </li>
              <li>
                <span class="n">05</span>
                <div>
                  <strong>Filmmaking</strong>
                  <p>Ideia, roteiro visual, gravação e edição de peças para marcas e artistas.</p>
                </div>
              </li>
            </ul>
          </section>

          <section class="section">
            <h2><span class="num">05</span> Ferramentas</h2>
            <ul class="tools">
              <li>
                <span>Lightroom</span>
                <span class="lvl"><span class="dots"><i class="on"></i><i class="on"></i><i class="on"></i></span>Avançado</span>
              </li>
              <li>
                <span>CapCut</span>
                <span class="lvl"><span class="dots"><i class="on"></i><i class="on"></i><i class="on"></i></span>Avançado</span>
              </li>
              <li>
                <span>Premiere Pro</span>
                <span class="lvl"><span class="dots"><i class="on"></i><i class="on"></i><i></i></span>Intermediário</span>
              </li>
              <li>
                <span>Photoshop</span>
                <span class="lvl"><span class="dots"><i class="on"></i><i class="on"></i><i></i></span>Intermediário</span>
              </li>
              <li>
                <span>Illustrator</span>
                <span class="lvl"><span class="dots"><i class="on"></i><i class="on"></i><i></i></span>Intermediário</span>
              </li>
              <li>
                <span>DaVinci Resolve</span>
                <span class="lvl"><span class="dots"><i class="on"></i><i></i><i></i></span>Básico</span>
              </li>
              <li>
                <span>After Effects</span>
                <span class="lvl"><span class="dots"><i class="on"></i><i></i><i></i></span>Básico</span>
              </li>
            </ul>
          </section>

          <section class="section">
            <h2><span class="num">06</span> Como trabalho</h2>
            <ul class="ways">
              <li>Falo com clareza com o cliente e mantenho um atendimento próximo.</li>
              <li>Cumpro os prazos de entrega combinados.</li>
              <li>Me adapto a eventos longos e a mudanças de última hora.</li>
              <li>Cuido do detalhe na seleção e na edição final.</li>
            </ul>
          </section>
        </aside>
      </main>

      <footer class="footer">
        <strong>DIEGOTVISUALS — CV 2026</strong>
        <span class="footer__right">
          diegotvisuals@gmail.com · +58 424 430 8107 · @diegot_visuals
        </span>
      </footer>
```

- [ ] **Step 4: Genera los dos PDFs con Chrome headless**

```powershell
$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
$root = (Get-Location).Path
$cvEn = [System.Uri]::new((Join-Path $root 'docs\cv-template-en.html')).AbsoluteUri
$cvPt = [System.Uri]::new((Join-Path $root 'docs\cv-template-pt.html')).AbsoluteUri

& $chrome --headless=new --disable-gpu --no-pdf-header-footer `
  --run-all-compositor-stages-before-draw --virtual-time-budget=8000 `
  --print-to-pdf="$root\assets\cv\CV-DIEGOTVISUALS-EN.pdf" `
  $cvEn

& $chrome --headless=new --disable-gpu --no-pdf-header-footer `
  --run-all-compositor-stages-before-draw --virtual-time-budget=8000 `
  --print-to-pdf="$root\assets\cv\CV-DIEGOTVISUALS-PT.pdf" `
  $cvPt
```

`[System.Uri]::new(...).AbsoluteUri` codifica los espacios de `MI PORTAFOLIO` y produce una URL `file:///` válida; no concatenes `file:///` a mano.

Si Chrome no está en esa ruta, usa Edge:

```powershell
$chrome = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
```

- [ ] **Step 5: Verifica que cada PDF tiene una sola página y peso razonable**

```powershell
$files = @(
  'assets\cv\CV-DIEGOTVISUALS-EN.pdf',
  'assets\cv\CV-DIEGOTVISUALS-PT.pdf'
)

foreach ($file in $files) {
  $bytes = [System.IO.File]::ReadAllBytes((Resolve-Path $file))
  $text = [System.Text.Encoding]::GetEncoding(28591).GetString($bytes)
  $pages = ([regex]::Matches($text, '/Type\s*/Page\b')).Count
  "{0}: {1:N0} KB, {2} página(s)" -f $file, ($bytes.Length / 1KB), $pages
}
```

Expected: ambos con `1 página(s)` y menos de 1 MB cada uno. Si hay 2 páginas, reduce el texto de una viñeta o ajusta el tamaño de fuente solo en esa plantilla; no cambies la plantilla española.

- [ ] **Step 6: Verifica visualmente los PDFs**

Abre ambos PDFs y comprueba:

- Una sola página A4.
- El retrato se ve completo.
- Ningún texto se corta en el borde derecho ni inferior.
- Los acentos y `ç`/`ã` se ven correctos.
- El pie oscuro llega hasta el borde.

- [ ] **Step 7: Checkpoint**

Run: `npm run build`
Expected: PASS. Comprueba que `dist/cv/CV-DIEGOTVISUALS-EN.pdf` y `dist/cv/CV-DIEGOTVISUALS-PT.pdf` existen.

---

### Task 17: Verificación integral, build y Netlify

**Files:**
- Modify: `docs/deploy-netlify.md`
- Modify: `docs/superpowers/plans/2026-11-14-i18n-rune-transition.md` solo si la ejecución revela una corrección necesaria.

**Interfaces:**
- Consumes: todo lo anterior.
- Produces: build limpio, ZIP de Netlify y documentación actualizada.

- [ ] **Step 1: Ejecuta pruebas y build desde cero**

```powershell
npm test
npm run build
```

Expected: pruebas PASS; build sin errores ni warnings de imports rotos.

- [ ] **Step 2: Levanta la vista previa de producción**

```powershell
npm run preview -- --port 4173
```

Abre `http://localhost:4173/` en Chrome. No uses el servidor de desarrollo para la verificación final: el service worker y los assets con hash solo se comportan como en producción en `preview`.

- [ ] **Step 3: Prueba la matriz de idiomas en escritorio**

Para cada combinación, recarga y evalúa:

```js
({
  lang: document.documentElement.lang,
  title: document.title,
  description: document.querySelector('meta[name="description"]')?.content,
  nav: document.querySelector('.site-nav a')?.textContent,
  hero: document.querySelector('.hero__line--big')?.textContent,
  workTitle: document.querySelector('#trabajo .section-title')?.textContent,
  caseTitle: document.querySelector('#best-works .case__title')?.textContent,
  skill: document.querySelector('.tool__area')?.textContent,
  about: document.querySelector('#about-text p')?.textContent,
  contact: document.querySelector('.contact__label')?.textContent,
  cv: document.getElementById('cv-button')?.getAttribute('href'),
  footer: document.querySelector('.site-footer__mid')?.textContent,
  htmlLang: document.documentElement.getAttribute('lang'),
})
```

Matriz:

| Entrada | Resultado esperado |
| --- | --- |
| `http://localhost:4173/` | ES, sin `?lang`, CV español |
| `http://localhost:4173/?lang=en` | EN, `?lang=en`, CV inglés |
| `http://localhost:4173/?lang=pt` | PT, `?lang=pt`, CV portugués |
| `?lang=en#trabajo` | EN y el hash se conserva |
| `?lang=fr` | ES y `?lang` desaparece |
| `localStorage.dgv-lang = 'pt'` y recarga sin query | PT |
| `localStorage.dgv-lang = 'pt'` y `?lang=en` | EN gana y localStorage pasa a `en` |

- [ ] **Step 4: Prueba la transición de runas y los cambios rápidos**

Con la página en ES y la sección de trabajo visible:

```js
// Antes del clic
const before = document.querySelectorAll('.is-runing').length;

// Haz clic en English y muestrea durante ~300 ms
await new Promise((resolve) => setTimeout(resolve, 300));
({
  before,
  during: document.querySelectorAll('.is-runing').length,
  runes: [...document.querySelectorAll('.is-runing')]
    .map((el) => el.textContent)
    .join('')
    .match(/[\u16A0-\u16FF]/g)?.length ?? 0,
  lang: document.documentElement.lang,
})
```

Expected: `during > 0`, `runes > 0`. Después de 1.5 s, `document.querySelectorAll('.is-runing').length === 0` y cada texto visible coincide con `t()`.

Repite haciendo clic en EN y luego en PT con menos de 150 ms de diferencia. Expected: no queda texto en inglés, no queda `.is-runing`, el título del hero no queda corrupto y el anuncio final es el de PT.

- [ ] **Step 5: Prueba reduced motion y pestaña oculta**

En Playwright, crea un contexto con `reducedMotion: 'reduce'`, carga `/?lang=es` y cambia a EN. Expected: el texto cambia al instante; `document.querySelectorAll('.is-runing').length === 0`; no aparece tinte dorado.

Para `document.hidden`, no es necesario simularlo en Playwright: revisa el código de `setLanguage` y confirma que `shouldAnimate` incluye `!document.hidden`. Si puedes, cambia de pestaña durante el cambio y vuelve; el texto debe estar completo.

- [ ] **Step 6: Prueba galería, reels y selector en móvil**

Con viewport 390×844:

1. La cabecera muestra `#lang-button` y `.menu-toggle`; “Hablemos” está oculto.
2. Abre el menú de idioma; abre el menú móvil; comprueba que solo uno queda abierto.
3. Abre el menú móvil; abre el menú de idioma; comprueba que el móvil se cierra.
4. Con teclado, abre el selector con Enter, recorre con flechas, selecciona con Enter y comprueba el foco.
5. Filtra la galería, cambia de página, cambia de idioma y verifica que se conservan filtro y página.
6. Reproduce un reel, cambia de idioma y verifica que el video no se pausa ni se recarga.

- [ ] **Step 7: Revisa consola y red**

En `vite preview`:

- Consola sin errores ni warnings de claves i18n faltantes.
- Ninguna petición 404 para `/cv/CV-DIEGOTVISUALS-EN.pdf` ni `/cv/CV-DIEGOTVISUALS-PT.pdf`.
- `document.querySelectorAll('[data-i18n]').length` no incluye nodos visibles con el texto español cuando `lang` es EN/PT, salvo marcas y datos excluidos.
- Service worker: puede seguir cacheando medios; no debe cachear HTML ni PDFs.

- [ ] **Step 8: Actualiza la documentación de Netlify**

Mide el build:

```powershell
$files = Get-ChildItem dist -Recurse -File
$size = ($files | Measure-Object Length -Sum).Sum
"{0:N1} MB / {1} archivos" -f ($size / 1MB), $files.Count
```

En `docs/deploy-netlify.md`:

1. Sustituye la fila:

```md
| `cv/CV-DIEGOTVISUALS.pdf` | CV que descarga el botón |
```

por:

```md
| `cv/CV-DIEGOTVISUALS.pdf` | CV en español |
| `cv/CV-DIEGOTVISUALS-EN.pdf` | CV en inglés |
| `cv/CV-DIEGOTVISUALS-PT.pdf` | CV en portugués |
```

2. Sustituye el peso total por el número medido.
3. Añade a “Revisión después de publicar”:

```md
- Selector de idioma: ES, EN y PT cambian toda la página y el CV.
- `?lang=en` y `?lang=pt` abren el idioma correcto; el español no lleva parámetro.
- La elección se conserva al recargar (localStorage `dgv-lang`).
- Los textos visibles hacen la transición de runas; con movimiento reducido cambian al instante.
- Galería y reels conservan su estado al cambiar de idioma.
```

- [ ] **Step 9: Regenera el ZIP de Netlify**

```powershell
$zip = 'C:\Users\Shockviny\AppData\Local\Temp\opencode\portafolio-netlify.zip'
if (Test-Path $zip) { Remove-Item $zip -Force }
Compress-Archive -Path 'dist\*' -DestinationPath $zip -CompressionLevel Optimal
Get-Item $zip | Select-Object FullName, @{Name='MB';Expression={[math]::Round($_.Length/1MB,1)}}
```

Expected: ZIP creado, con `index.html`, `assets/`, `img/`, `video/`, `cv/` y `sw.js`; sin `node_modules` ni originales.

- [ ] **Step 10: Checkpoint final**

```powershell
npm test
npm run build
Test-Path dist\cv\CV-DIEGOTVISUALS-EN.pdf
Test-Path dist\cv\CV-DIEGOTVISUALS-PT.pdf
```

Expected: PASS, build correcto y ambos `True`. No hay commit porque el proyecto no es un repositorio git.

---

## Autoevaluación del plan

### Cobertura del spec

| Requisito del spec | Tarea |
| --- | --- |
| Selector con icono, código y desplegable | 5 |
| Prioridad `?lang` → localStorage → ES, sin flash | 4, 17 |
| Traducción de HTML estático y meta | 4, 6 |
| Traducción de galería, filtros, contador y alt | 7 |
| Reels sin recrear videos | 8 |
| Servicios sin recrear medios | 9 |
| Casos destacados | 10 |
| Skills y medidores | 11 |
| Sobre mí, stats y pilares | 12 |
| Contacto, tarjetas, CV y marquesinas | 13 |
| Limpieza de datos sin romper módulos | 3, 13.5 |
| Runas visibles, tinte, reduced motion y cancelación | 14, 15 |
| Cambio rápido e intro del hero | 14, 15, 17 |
| CV EN/PT y PDFs | 16 |
| Build, ZIP y documentación Netlify | 17 |
| Accesibilidad del selector y anuncio `aria-live` | 4, 5, 17 |

### Consistencia de interfaces

- `t()` y los diccionarios usan las mismas rutas en ES/EN/PT; la prueba de forma de Tarea 2 y la de cobertura de Tarea 3 lo verifican.
- `services.items.<id>.tags.<n>` y `services.items.<id>.media.<n>` coinciden con `tagCount` y `media.length`.
- `best.items.<id>.tags.<n>` coincide con los 3 tags de cada caso.
- `worksAlts.<slug>` cubre los 89 slugs de `works`.
- `skills.levels.<basic|intermediate|advanced>` coincide con `rank` 1/2/3.
- `skills.tools.<areaKey>.area` es un string, no un objeto; el markup usa la ruta completa.
- `softSkills` es `string[]` y coincide con las claves de `skills.soft`.
- `site.cv` y `site.cvName` usan las mismas tres claves `es/en/pt` que `LANGUAGES`.
- La Tarea 3 solo añade campos; la Tarea 13.5 elimina los textos antiguos cuando ya nadie los lee. Así cada checkpoint intermedio sigue siendo ejecutable.
- El motor de runas recibe elementos ya traducidos; nunca traduce ni decide el idioma.
- `cancelRuneTransition()` se llama antes de aplicar el idioma nuevo, de modo que una transición vieja no puede sobrescribir la nueva.
- Los nodos desconectados de la galería conservan sus enlaces y se actualizan aunque no estén en el DOM; al reaparecer ya están traducidos.

### Riesgos residuales

1. **Fuente rúnica:** Windows suele traer `Segoe UI Historic`; si la captura muestra cuadros, la Tarea 14 Step 6 deja el plan B del subset WOFF2.
2. **Reflow por anchos de runas:** el `min-height` evita saltos verticales, pero un título muy largo podría cambiar de ancho durante ~0.9 s. Es aceptable y está limitado al viewport.
3. **PDFs:** si una traducción ocupa más de una página, se recorta texto en la plantilla EN/PT, no en la española. La verificación de página es obligatoria.
4. **Service worker:** los PDFs no están en `MEDIA`, así que no se cachean; no hace falta subir `CACHE` en `assets/sw.js`.

### Handoff

El plan está completo. Antes de ejecutar, elige el método:

- **Native (recomendado):** ejecutar las tareas en esta sesión con `executing-plans`, porque las interfaces entre i18n, runas y módulos están acopladas y conviene ajustar sobre la marcha. Respeta el orden: 1–13, luego 13.5 (limpieza), y después 14–17.
- **Subagent-driven:** repartir tareas por módulos con `subagent-driven-development`; útil si se paralizan HTML/CSS, diccionarios y CVs, pero requiere revisar los contratos de `js/i18n/index.js` antes de repartir. No ejecutes la limpieza 13.5 hasta que todos los módulos estén migrados.

No se ha modificado ningún archivo de implementación todavía. El siguiente paso es revisar este plan y elegir el método de ejecución.
