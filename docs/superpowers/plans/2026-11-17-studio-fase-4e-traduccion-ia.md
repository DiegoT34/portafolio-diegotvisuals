# Estudio — Fase 4E: traducción asistida por IA — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans`. Pasos con checkbox (`- [ ]`).

**Goal:** Traducir textos pendientes al inglés y al portugués desde el estudio con DeepL, con clave local, confirmación antes de cada gasto y un solo paso de historial.

**Architecture:** `scripts/studio/ai.mjs` gestiona la clave y llama a DeepL con `fetchImpl` inyectable. El servidor expone estado, conexión y traducción; `api.js` y los paneles los consumen. Sin librerías nuevas.

**Tech Stack:** Node.js 20.19+, módulos ES, `node:test`, HTML/CSS/JS sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-11-17-studio-calidad-de-vida-ia-design.md` (bloque E).

## Global Constraints

- Sin git; el registro es el ledger `docs/superpowers/plans/2026-11-15-studio-contenido-local-ledger.md`.
- DeepL con clave local en `%LOCALAPPDATA%\DiegotVisuals\studio-ai.json`, fuera del proyecto.
- La clave **nunca** se devuelve al navegador ni entra en el ZIP; se guarda con permisos restringidos.
- Endpoint: `https://api-free.deepl.com/v2/translate` para claves terminadas en `:fx`, si no `https://api.deepl.com/v2/translate`.
- Sin llamadas a DeepL en carga, guardado ni tests: solo al pulsar un botón y tras confirmación.
- Máximo 100 textos por lote y 4000 caracteres por texto; se preservan placeholders `{...}` y saltos de línea.
- Suite base **141/141**; cada tarea añade pruebas y la deja en verde.
- CSS con caché-busting: este bloque usa `?v=20261117-8`.
- Sin deploy, sin publicar y sin contenido real traducido durante las pruebas.

## Review Focus

1. **Clave nunca expuesta:** `/api/ai/status` no debe incluir `key`, y los tests con `fetchImpl` falso no deben llamar a la red.
2. **Placeholders y saltos de línea:** la traducción los conserva o se revierte el lote.
3. **Confirmación previa:** sin confirmar no hay llamada a la API ni cambio en el store.
4. **Un solo undo:** traducir un lote crea una sola entrada etiquetada “Traducir con IA”.
5. **Error de DeepL:** no modifica el store y muestra un mensaje claro.

---

## Task 1: módulo `ai.mjs`

**Files:**
- Create: `scripts/studio/ai.mjs`
- Create: `tests/studio-ai.test.js`

**Interfaces:**
- Produces: `aiConfigFile(env)`, `getAiStatus({file})`, `connectAi({key,file})`, `disconnectAi({file})`, `translateTexts({texts,target,file,fetchImpl,now})`.

- [ ] **Step 1: Pruebas que fallan**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getAiStatus, connectAi, disconnectAi, translateTexts } from '../scripts/studio/ai.mjs';

function response(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

test('connectAi guarda la clave sin exponerla en el estado', async () => {
  const file = join(await mkdtemp(join(tmpdir(), 'dgv-ai-')), 'ai.json');
  const status = await connectAi({ key: 'clave-secreta', file });
  assert.equal(status.configured, true);
  assert.equal('key' in status, false);
  const saved = JSON.parse(await readFile(file, 'utf8'));
  assert.equal(saved.key, 'clave-secreta');
  assert.equal((await getAiStatus({ file })).configured, true);
  await disconnectAi({ file });
  assert.equal((await getAiStatus({ file })).configured, false);
});

test('translateTexts usa el endpoint free y conserva placeholders', async () => {
  const file = join(await mkdtemp(join(tmpdir(), 'dgv-ai-')), 'ai.json');
  await connectAi({ key: 'abc:fx', file });
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    const body = JSON.parse(options.body);
    return response({ translations: body.text.map((text) => text.toUpperCase()) });
  };
  const result = await translateTexts({
    texts: ['Hola {count}\nlinia'], target: 'EN', file, fetchImpl,
  });
  assert.match(calls[0].url, /api-free\.deepl\.com/);
  assert.equal(result.translations[0], 'HOLA {COUNT}\nLINIA');
});

test('translateTexts valida lote y target', async () => {
  const file = join(await mkdtemp(join(tmpdir(), 'dgv-ai-')), 'ai.json');
  await connectAi({ key: 'abc', file });
  await assert.rejects(
    translateTexts({ texts: [], target: 'EN', file, fetchImpl: async () => response({}) }),
    /textos/i
  );
  await assert.rejects(
    translateTexts({ texts: ['a'], target: 'XX', file, fetchImpl: async () => response({}) }),
    /idioma/i
  );
});
```

- [ ] **Step 2: Verificar que falla**

Run: `node --test tests/studio-ai.test.js`
Expected: FAIL con módulo no encontrado.

- [ ] **Step 3: Implementar**

`scripts/studio/ai.mjs`:

```js
import { mkdir, writeFile, readFile, chmod } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';

export function aiConfigFile(env = process.env) {
  const base = env.LOCALAPPDATA || env.XDG_CONFIG_HOME || join(homedir(), '.config');
  return join(base, 'DiegotVisuals', 'studio-ai.json');
}

const ENDPOINT_FREE = 'https://api-free.deepl.com/v2/translate';
const ENDPOINT_PAID = 'https://api.deepl.com/v2/translate';
const LANGS = { EN: 'EN', PT: 'PT' };

async function readConfig(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

async function writeConfig(file, config) {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(config, null, 2), 'utf8');
  try { await chmod(file, 0o600); } catch {}
}

export async function getAiStatus({ file = aiConfigFile() } = {}) {
  const config = await readConfig(file);
  return { configured: Boolean(config.key), provider: config.key ? 'deepl' : null, error: null };
}

export async function connectAi({ key, file = aiConfigFile(), now = new Date() } = {}) {
  if (typeof key !== 'string' || !key.trim()) {
    const error = new Error('Pega una clave de DeepL.');
    error.status = 400;
    throw error;
  }
  await writeConfig(file, { provider: 'deepl', key: key.trim(), connectedAt: now.toISOString() });
  return getAiStatus({ file });
}

export async function disconnectAi({ file = aiConfigFile() } = {}) {
  await writeConfig(file, {});
  return getAiStatus({ file });
}

export async function translateTexts({
  texts,
  target,
  file = aiConfigFile(),
  fetchImpl = fetch,
} = {}) {
  if (!Array.isArray(texts) || !texts.length || texts.length > 100 || texts.some((t) => typeof t !== 'string')) {
    const error = new Error('Se requieren entre 1 y 100 textos.');
    error.status = 400;
    throw error;
  }
  if (texts.some((text) => text.length > 4000)) {
    const error = new Error('Un texto supera 4000 caracteres.');
    error.status = 400;
    throw error;
  }
  if (!LANGS[target]) {
    const error = new Error('Idioma de destino no admitido.');
    error.status = 400;
    throw error;
  }
  const config = await readConfig(file);
  if (!config.key) {
    const error = new Error('Configura la clave de DeepL en Ajustes.');
    error.status = 400;
    throw error;
  }
  const url = config.key.endsWith(':fx') ? ENDPOINT_FREE : ENDPOINT_PAID;
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: {
      authorization: `DeepL-Auth-Key ${config.key}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ text: texts, target_lang: LANGS[target], preserve_formatting: true }),
  });
  if (!response.ok) {
    let message = `DeepL respondió ${response.status}.`;
    try {
      const data = await response.json();
      if (data?.message) message = data.message;
    } catch {}
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  const data = await response.json();
  const translations = Array.isArray(data.translations)
    ? data.translations.map((item) => item.text)
    : [];
  if (translations.length !== texts.length) {
    throw new Error('DeepL devolvió un número de traducciones distinto.');
  }
  const placeholdersOk = translations.every((text, index) => {
    const expected = [...String(texts[index]).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    const actual = [...String(text).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    return JSON.stringify(expected) === JSON.stringify(actual);
  });
  if (!placeholdersOk) {
    throw new Error('La traducción cambió los placeholders; no se aplicó ningún cambio.');
  }
  return { translations };
}
```

- [ ] **Step 4: Verificar**

Run: `npm test` → suite en verde.

## Task 2: rutas del servidor y API del cliente

**Files:**
- Modify: `scripts/studio/server.mjs`, `studio/api.js`, `tests/studio-server.test.js`

- [ ] **Step 1: Rutas**

En `server.mjs`, importa las cuatro funciones y añade:

```js
  if (url.pathname === '/api/ai/status' && req.method === 'GET') {
    return send(res, 200, await getAiStatus({ file: deps.aiFile }));
  }
  if (url.pathname === '/api/ai/connect' && req.method === 'POST') {
    const body = await readJsonBody(req);
    return send(res, 200, await connectAi({ key: body.key, file: deps.aiFile }));
  }
  if (url.pathname === '/api/ai/disconnect' && req.method === 'POST') {
    return send(res, 200, await disconnectAi({ file: deps.aiFile }));
  }
  if (url.pathname === '/api/ai/translate' && req.method === 'POST') {
    const body = await readJsonBody(req);
    return send(res, 200, await translateTexts({
      texts: body.texts,
      target: body.target,
      file: deps.aiFile,
      fetchImpl: deps.aiFetch ?? fetch,
    }));
  }
```

`deps.aiFile` por defecto debe ser `aiConfigFile()`. En tests se inyecta un archivo temporal y un `fetchImpl` falso.

- [ ] **Step 2: Cliente**

En `api.js`: `aiStatus`, `aiConnect(key)`, `aiDisconnect`, `aiTranslate(texts, target)`.

- [ ] **Step 3: Prueba de ruta**

En `tests/studio-server.test.js`, con `deps: { aiFile: temporal, aiFetch: falso }`:
- `GET /api/ai/status` → 200 sin `key`.
- `POST /api/ai/connect` con clave → 200.
- `POST /api/ai/translate` con un texto → 200 con `translations` del mock.
- sin clave → 400.

- [ ] **Step 4: Verificar**

Run: `npm test` → suite en verde.

## Task 3: UI en Ajustes

**Files:**
- Modify: `studio/panels/settings.js`, `studio/studio.css`

- [ ] **Step 1: Bloque IA**

Tras el bloque de Netlify, si hay token de IA configurado o siempre, añade `block('Traducción automática (IA)')` con:
- Estado: **Conectado a DeepL** o **Sin clave**.
- Input `type=password` para la clave y botón **Guardar clave**, con confirmación.
- Botón **Quitar clave** si está conectado.
- Texto: “La clave se guarda solo en tu PC. Cada traducción llama a DeepL y puede tener coste.”

Usa `ctx.api.aiStatus()` en el `Promise.all` de `render()` y llama a `ctx.refreshNetlifyStatus()`-style refresh local tras conectar.

- [ ] **Step 2: Verificar**

Run: `npm test`. En navegador con `/api/ai/status` simulado: estado y botones correctos; la clave nunca aparece en el DOM. Sin llamar a DeepL.

## Task 4: Botones de traducción en los paneles

**Files:**
- Modify: `studio/panels/translations.js`, `studio/panels/home.js`, `studio/studio.css`

- [ ] **Step 1: Traducir pendientes**

En `translations.js`:
- Botones **Traducir pendientes (EN)** y **(PT)** cerca del selector de idioma.
- Al pulsar:
  1. Recoge `rows = translationRows(i18n, { lang, mode:'textos', onlyPending:true, ... })`.
  2. Si `!rows.length`, toast y salir.
  3. Diálogo de confirmación con: proveedor DeepL, idioma, número de textos y aviso de coste; botones **Traducir** y **Cancelar**.
  4. Tras confirmar, `const result = await ctx.api.aiTranslate(rows.map(r=>r.es), lang)`.
  5. Un solo `ctx.store.update('i18n', (next) => rows.forEach((row,i)=>setAtPath(next[lang],row.path,result.translations[i])), { label: 'Traducir con IA' })`.
  6. `draw()` y toast con **Deshacer**.

- [ ] **Step 2: Copiar desde ES en paneles**

En `home.js`, junto a **Copiar todo desde ES**, añade **Traducir desde ES** que use el mismo flujo de confirmación para las rutas de `hero/nav/footer`. Para no duplicar código, extrae un helper `translateWithConfirm(ctx, texts, lang, apply)` en `studio/translations-data.js` (puro salvo el diálogo, con `confirm` inyectable en tests).

- [ ] **Step 3: Verificar**

Run: `npm test`. En navegador con `fetch` de DeepL simulado: confirmar traduce y crea una entrada “Traducir con IA”; cancelar no cambia nada; un error de DeepL deja el estado **Limpio** y muestra el mensaje. Sin llamadas reales.

## Task 5: Cierre del bloque

**Files:**
- Modify: `studio/index.html` (CSS a `?v=20261117-8`), README, `docs/studio.md`, `docs/deploy-netlify.md`, ledger.

- [ ] **Step 1: Documentar y verificar**

Documenta la clave local, el aviso de coste, los botones y que la traducción es reversible. Ejecuta `npm test` y `npm run build`; verifica los cinco puntos del Review Focus, sin overflow y con consola limpia. Confirma que no se hizo ninguna llamada real a DeepL ni se gastó dinero.
