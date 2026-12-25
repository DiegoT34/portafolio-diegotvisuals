import { getAtPath } from './state.js';
import { isPendingTranslation } from '../scripts/studio/translation-rules.mjs';

const normalize = (value) =>
  String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function translateWithConfirm({
  texts,
  target,
  api,
  store,
  apply,
  onDone,
  label = 'Traducir con IA',
  createDialog = () => {
    const dialog = document.createElement('dialog');
    dialog.innerHTML = `<h3>Traducir con IA</h3><div id="ai-body"></div><menu><button value="cancel">Cancelar</button><button id="ai-go" type="button" class="primary">Traducir</button></menu>`;
    document.body.append(dialog);
    dialog.addEventListener('close', () => dialog.remove());
    return dialog;
  },
  confirm = () => true,
}) {
  if (!texts.length) return Promise.resolve(false);
  if (!confirm(`DeepL traducirá ${texts.length} texto(s) al ${target}. Esto puede tener coste. ¿Continuar?`)) {
    return Promise.resolve(false);
  }
  const dialog = createDialog();
  const cancelButton = dialog.querySelector('button[value=cancel]');
  if (cancelButton) {
    cancelButton.addEventListener('click', () => dialog.close());
  }
  const body = dialog.querySelector('#ai-body');
  if (body && typeof document !== 'undefined') {
    const p = document.createElement('p');
    p.className = 'warn';
    p.textContent = `DeepL · ${texts.length} texto(s) al ${target}. Puede tener coste.`;
    body.append(p);
  }
  return new Promise((resolve) => {
    const go = dialog.querySelector('#ai-go');
    if (!go) {
      resolve(false);
      return;
    }
    go.addEventListener('click', async () => {
      go.disabled = true;
      try {
        const result = await api.aiTranslate(texts, target);
        store.update('i18n', (i18n) => apply(i18n, result.translations), { label });
        dialog.close();
        onDone?.();
        resolve(true);
      } catch (error) {
        dialog.close();
        onDone?.(error);
        resolve(false);
      }
    });
    dialog.showModal();
  });
}

export function collectAllTexts(i18n) {
  const paths = [];
  const texts = [];
  const walk = (node, prefix) => {
    Object.entries(node ?? {}).forEach(([key, value]) => {
      if (key === 'a11y') return;
      const path = prefix ? `${prefix}.${key}` : key;
      if (typeof value === 'string') {
        paths.push(path);
        texts.push(value);
      } else if (value && typeof value === 'object') {
        walk(value, path);
      }
    });
  };
  walk(i18n?.es, '');
  return { paths, texts };
}

export function collectPendingTexts(i18n, lang) {
  const { paths } = collectAllTexts(i18n);
  const pendingPaths = paths.filter((path) => {
    const es = getAtPath(i18n.es, path);
    const value = getAtPath(i18n[lang], path);
    return isPendingTranslation(es, value, path);
  });
  return {
    paths: pendingPaths,
    texts: pendingPaths.map((path) => getAtPath(i18n.es, path)),
  };
}

export function pendingCounts(i18n) {
  return {
    en: collectPendingTexts(i18n, 'en').paths.length,
    pt: collectPendingTexts(i18n, 'pt').paths.length,
  };
}

export function sectionProgress(i18n, { lang = 'en', mode = 'textos', section = 'todo' } = {}) {
  const rows = translationRows(i18n, { lang, mode, section, onlyPending: false, query: '' });
  return {
    translated: rows.filter((row) => !row.pending).length,
    total: rows.length,
  };
}

export function translationRows(
  i18n,
  { lang = 'en', mode = 'textos', section = 'todo', query = '', onlyPending = true } = {}
) {
  const entries = [];
  if (mode === 'fotos') {
    Object.entries(i18n.es?.worksAlts ?? {}).forEach(([slug, es]) => {
      entries.push({ path: `worksAlts.${slug}`, es, section: 'fotos' });
    });
  } else {
    const walk = (node, prefix) => {
      Object.entries(node ?? {}).forEach(([key, value]) => {
        if (key === 'a11y' || key === 'worksAlts') return;
        const path = prefix ? `${prefix}.${key}` : key;
        if (typeof value === 'string') {
          entries.push({ path, es: value, section: (prefix || key).split('.')[0] });
        } else if (value && typeof value === 'object') {
          walk(value, path);
        }
      });
    };
    walk(i18n.es, '');
  }

  const needle = normalize(query.trim());
  return entries
    .map((row) => {
      const value = getAtPath(i18n[lang], row.path);
      const text = typeof value === 'string' ? value : '';
      const pending =
        mode === 'fotos'
          ? !text.trim() || text === row.es
          : isPendingTranslation(row.es, text, row.path);
      return { ...row, value: text, pending };
    })
    .filter(
      (row) =>
        (section === 'todo' || row.section === section) &&
        (!onlyPending || row.pending) &&
        (!needle || normalize(row.path).includes(needle) || normalize(row.es).includes(needle))
    );
}
