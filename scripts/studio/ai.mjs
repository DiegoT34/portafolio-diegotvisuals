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

const PLACEHOLDER = /\{(\w+)\}/g;
const TOKEN = /\b[a-z0-9][a-z0-9._-]*\b|\b\d+(?:[.,]\d+)*\b/gi;

const marker = (index) => {
  let letters = '';
  let value = index;
  do {
    letters = String.fromCharCode(97 + (value % 26)) + letters;
    value = Math.floor(value / 26) - 1;
  } while (value >= 0);
  return `\u27E6DG${letters}\u27E7`;
};

export function protectTokens(text) {
  const values = [];
  const protectedText = String(text).replace(TOKEN, (match) => {
    if (/^\d+(?:[.,]\d+)*$/.test(match) || /[._-]/.test(match) || /\d/.test(match)) {
      const index = values.push(match) - 1;
      return marker(index);
    }
    return match;
  });
  return { protectedText, values };
}

export function restoreTokens(text, values) {
  return String(text).replace(/\u27E6DG([a-z]+)\u27E7/g, (full, letters) => {
    let index = 0;
    for (const char of letters) {
      index = index * 26 + (char.charCodeAt(0) - 97 + 1);
    }
    return values[index - 1] ?? full;
  });
}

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
  try {
    await chmod(file, 0o600);
  } catch {}
}

export async function getAiStatus({ file = aiConfigFile() } = {}) {
  const config = await readConfig(file);
  return {
    configured: Boolean(config.key),
    provider: config.key ? 'deepl' : null,
    error: null,
  };
}

export async function connectAi({ key, file = aiConfigFile(), now = new Date() } = {}) {
  if (typeof key !== 'string' || !key.trim()) {
    const error = new Error('Pega una clave de DeepL.');
    error.status = 400;
    throw error;
  }
  await writeConfig(file, {
    provider: 'deepl',
    key: key.trim(),
    connectedAt: now.toISOString(),
  });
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
  if (
    !Array.isArray(texts) ||
    !texts.length ||
    texts.length > 100 ||
    texts.some((text) => typeof text !== 'string')
  ) {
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
  const protectedTexts = texts.map((text) => protectTokens(text));
  const newlines = texts.map((text) => (String(text).match(/\n/g) ?? []).length);
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: {
      authorization: `DeepL-Auth-Key ${config.key}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      text: protectedTexts.map((item) => item.protectedText),
      target_lang: LANGS[target],
      preserve_formatting: true,
    }),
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
  const restored = translations.map((text, index) =>
    restoreTokens(text, protectedTexts[index].values)
  );
  const placeholdersOk = restored.every((text, index) => {
    const expected = [...String(texts[index]).matchAll(PLACEHOLDER)]
      .map((match) => match[1].toLowerCase())
      .sort();
    const actual = [...String(text).matchAll(PLACEHOLDER)]
      .map((match) => match[1].toLowerCase())
      .sort();
    if (JSON.stringify(expected) !== JSON.stringify(actual)) return false;
    return (String(text).match(/\n/g) ?? []).length === newlines[index];
  });
  if (!placeholdersOk) {
    throw new Error(
      'La traducción cambió placeholders o saltos de línea; no se aplicó ningún cambio.'
    );
  }
  return { translations: restored };
}
