export function createDraft({
  storage,
  key = 'dgv-studio-draft-v1',
  now = () => Date.now(),
} = {}) {
  let memory = null;
  let timer = 0;
  let pending = null;

  function readRaw() {
    try {
      const value = storage.getItem(key);
      return value ? JSON.parse(value) : null;
    } catch {
      return memory;
    }
  }

  function writeRaw(value) {
    memory = value;
    try {
      storage.setItem(key, JSON.stringify(value));
    } catch {
      // se queda solo en memoria
    }
  }

  return {
    save(changes, ttlMs = 5000) {
      clearTimeout(timer);
      pending = changes;
      if (ttlMs <= 0) {
        writeRaw({ savedAt: now(), changes });
        pending = null;
        return;
      }
      timer = setTimeout(() => {
        writeRaw({ savedAt: now(), changes: pending });
        pending = null;
      }, ttlMs);
    },
    flush() {
      if (!pending) return;
      clearTimeout(timer);
      writeRaw({ savedAt: now(), changes: pending });
      pending = null;
    },
    load() {
      const value = readRaw();
      return value && typeof value.savedAt === 'number' && value.changes ? value : null;
    },
    clear() {
      clearTimeout(timer);
      pending = null;
      memory = null;
      try {
        storage.removeItem(key);
      } catch {}
    },
    isNewer(draftAt, contentAt) {
      return Number(draftAt) > Number(contentAt ?? 0);
    },
  };
}
