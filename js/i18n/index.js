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
