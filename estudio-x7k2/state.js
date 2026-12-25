const TRACKED = new Set(['site', 'works', 'reels', 'services', 'bestWorks', 'skills', 'i18n']);

export function createStore(initial, { historyLimit = 50 } = {}) {
  let state = structuredClone(initial);
  let saved = structuredClone(initial);
  let undoStack = [];
  let redoStack = [];
  const dirty = new Set();
  const listeners = new Set();
  const snapshot = () => structuredClone(state);
  const notify = () => listeners.forEach((listener) => listener(state));
  const syncDirtyFromSaved = () => {
    dirty.clear();
    TRACKED.forEach((key) => {
      if (JSON.stringify(state[key]) !== JSON.stringify(saved[key])) dirty.add(key);
    });
  };

  return {
    get: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    update(key, mutator, { history = true, label = '' } = {}) {
      if (!TRACKED.has(key)) throw new Error(`Colección no editable: ${key}`);
      const before = snapshot();
      mutator(state[key]);
      if (history) {
        undoStack.push({ snapshot: before, label });
        if (undoStack.length > historyLimit) undoStack.shift();
        redoStack = [];
      }
      dirty.add(key);
      notify();
    },
    updateMany(keys, mutator, { history = true, label = '' } = {}) {
      const editable = keys.filter((key) => TRACKED.has(key));
      const before = snapshot();
      mutator(state);
      if (history) {
        undoStack.push({ snapshot: before, label });
        if (undoStack.length > historyLimit) undoStack.shift();
        redoStack = [];
      }
      editable.forEach((key) => dirty.add(key));
      notify();
    },
    undo() {
      const entry = undoStack.pop();
      if (!entry) return null;
      redoStack.push({ snapshot: snapshot(), label: entry.label });
      state = entry.snapshot;
      syncDirtyFromSaved();
      notify();
      return entry.label || 'Cambio';
    },
    redo() {
      const entry = redoStack.pop();
      if (!entry) return null;
      undoStack.push({ snapshot: snapshot(), label: entry.label });
      state = entry.snapshot;
      syncDirtyFromSaved();
      notify();
      return entry.label || 'Cambio';
    },
    history() {
      const start = Math.max(0, undoStack.length - 10);
      return undoStack.slice(start).map((entry, index) => ({
        index: start + index,
        label: entry.label || 'Cambio',
      }));
    },
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
    dirty: () => dirty.size > 0,
    dirtyKeys: () => [...dirty],
    changes: () =>
      Object.fromEntries(
        [...dirty].filter((key) => TRACKED.has(key)).map((key) => [key, state[key]])
      ),
    markSaved() {
      saved = snapshot();
      dirty.clear();
      notify();
    },
    isSavedAs: (value) => JSON.stringify(value) === JSON.stringify(saved),
  };
}

export function undoCountForIndex(history, targetIndex) {
  return history.filter((entry) => entry.index >= targetIndex).length;
}

export function moveItem(list, from, to) {
  const next = [...list];
  if (from === to || from < 0 || to < 0 || from >= next.length || to >= next.length) return next;
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function splitTitle(html) {
  const match = String(html).match(/^(.*?)(?:<br\s*\/?>)?\s*<em>(.*?)<\/em>$/s);
  if (!match) return { line1: String(html), line2: '' };
  return { line1: match[1].trim(), line2: match[2].trim() };
}

export function composeTitle(line1, line2) {
  const escape = (value) =>
    String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  const first = escape(line1).trim();
  const second = escape(line2).trim();
  return second ? `${first}<br /><em>${second}</em>` : first;
}

export function getAtPath(source, path) {
  const keys = String(path)
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .filter(Boolean);
  return keys.reduce(
    (node, key) => (node === null || node === undefined ? undefined : node[key]),
    source
  );
}

export function setAtPath(source, path, value) {
  const keys = String(path)
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .filter(Boolean);
  const last = keys.pop();
  let node = source;
  for (const key of keys) {
    if (node[key] === null || typeof node[key] !== 'object') {
      node[key] = /^\d+$/.test(key) ? [] : {};
    }
    node = node[key];
  }
  node[last] = value;
  return source;
}

export function coverage(i18n) {
  const flatten = (value, path = '') => {
    if (typeof value === 'string') return [[path, value]];
    if (Array.isArray(value)) {
      return value.flatMap((item, index) => flatten(item, `${path}[${index}]`));
    }
    if (value && typeof value === 'object') {
      return Object.entries(value).flatMap(([key, item]) =>
        flatten(item, path ? `${path}.${key}` : key)
      );
    }
    return [];
  };

  const base = flatten(i18n.es);
  return Object.fromEntries(
    ['es', 'en', 'pt'].map((lang) => {
      const dictionary = new Map(flatten(i18n[lang]));
      let translated = 0;
      let pending = 0;
      base.forEach(([key, value]) => {
        if (typeof value !== 'string') return;
        const other = dictionary.get(key);
        if (typeof other !== 'string' || !other.trim() || other === value) pending += 1;
        else translated += 1;
      });
      const total = translated + pending;
      // Español es la fuente: no se cuenta como pendiente.
      return [
        lang,
        lang === 'es' ? { total, translated: total, pending: 0 } : { total, translated, pending },
      ];
    })
  );
}

export function sectionCoverage(i18n) {
  return Object.keys(i18n.es ?? {}).map((section) => ({
    section,
    ...coverage({
      es: i18n.es[section],
      en: i18n.en?.[section] ?? {},
      pt: i18n.pt?.[section] ?? {},
    }),
  }));
}
