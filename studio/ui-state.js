const KEY = 'dgv-studio-ui-v1';

const DEFAULT = {
  panel: 'resumen',
  langs: {},
  filters: {
    work: 'todo',
    workQuery: '',
    workView: 'grid',
    workSysFilter: '',
    libraryOnlyUnused: false,
  },
  scroll: {},
};

function cloneDefault() {
  return structuredClone(DEFAULT);
}

function safeStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function loadUiState(storage = safeStorage()) {
  try {
    const raw = storage?.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return cloneDefault();
    return {
      ...cloneDefault(),
      ...parsed,
      langs: { ...DEFAULT.langs, ...(parsed.langs ?? {}) },
      filters: { ...DEFAULT.filters, ...(parsed.filters ?? {}) },
      scroll: { ...DEFAULT.scroll, ...(parsed.scroll ?? {}) },
    };
  } catch {
    return cloneDefault();
  }
}

export function saveUiState(state, storage = safeStorage()) {
  try {
    storage?.setItem(KEY, JSON.stringify(state));
  } catch {}
}

export function createUiState({ storage = safeStorage(), panels = [] } = {}) {
  let state = loadUiState(storage);
  const validPanels = new Set(panels);
  if (validPanels.size && !validPanels.has(state.panel)) {
    state.panel = validPanels.has('resumen') ? 'resumen' : [...validPanels][0];
  }
  const persist = () => saveUiState(state, storage);

  return {
    get: () => state,
    panel: () => state.panel,
    setPanel(panel) {
      state.panel = panel;
      persist();
    },
    lang(panel, fallback = 'es') {
      return state.langs[panel] ?? fallback;
    },
    setLang(panel, lang) {
      state.langs[panel] = lang;
      persist();
    },
    filter(key, fallback) {
      return state.filters[key] ?? fallback;
    },
    setFilter(key, value) {
      state.filters[key] = value;
      persist();
    },
    scroll(panel) {
      return Number(state.scroll[panel]) || 0;
    },
    setScroll(panel, value) {
      state.scroll[panel] = Math.max(0, Number(value) || 0);
      persist();
    },
    reset() {
      state = cloneDefault();
      persist();
    },
  };
}
