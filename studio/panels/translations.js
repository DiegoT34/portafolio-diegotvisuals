import { languageTabs, textField } from '../fields.js';
import { getAtPath, setAtPath } from '../state.js';
import {
  translationRows,
  sectionProgress,
  translateWithConfirm,
  collectPendingTexts,
} from '../translations-data.js';

const LANGS = ['en', 'pt'];

export default {
  label: 'Traducciones',
  keys: ['i18n'],
  mount(root, ctx) {
    let lang = ctx.ui.lang('traducciones', 'en');
    if (!LANGS.includes(lang)) lang = 'en';
    let mode = 'textos';
    let section = 'todo';
    let query = '';
    let onlyPending = true;

    root.innerHTML = `
      <h2>Traducciones</h2>
      <div id="lang"></div>
      <div class="toolbar">
        <select id="mode">
          <option value="textos">Textos</option>
          <option value="fotos">Fotos</option>
        </select>
        <select id="section"></select>
        <input id="search" type="text" placeholder="Buscar..." aria-label="Buscar traducciones" autocomplete="off" />
        <label class="filter"><input type="checkbox" id="pending" checked /> Solo pendientes</label>
        <button id="ai-translate-en" type="button">Traducir pendientes (EN)</button>
        <button id="ai-translate-pt" type="button">Traducir pendientes (PT)</button>
        <button id="ai-translate-all" type="button" class="primary">Traducir todo lo pendiente (EN + PT)</button>
      </div>
      <p class="hint">Pendiente = texto vacío o igual que el español, salvo cadenas cortas y textos fijos. Los alts se revisan en la pestaña Fotos.</p>
      <div id="rows"></div>
    `;

    const langBox = root.querySelector('#lang');
    const modeSelect = root.querySelector('#mode');
    const sectionSelect = root.querySelector('#section');
    const searchInput = root.querySelector('#search');
    const pendingInput = root.querySelector('#pending');
    const rowsBox = root.querySelector('#rows');

    function refreshProgress() {
      rowsBox.querySelectorAll('h3[data-section]').forEach((heading) => {
        const name = heading.dataset.section;
        const progress = sectionProgress(ctx.store.get().i18n, { lang, mode, section: name });
        heading.textContent = `${name} — ${progress.translated}/${progress.total}`;
      });
    }

    function draw() {
      langBox.replaceChildren(
        languageTabs(lang, (next) => {
          lang = next;
          ctx.ui.setLang('traducciones', next);
          draw();
        })
      );

      const all = translationRows(ctx.store.get().i18n, { lang, mode, onlyPending: false });
      const names = [...new Set(all.map((row) => row.section))];
      sectionSelect.innerHTML =
        `<option value="todo">Todas (${all.length})</option>` +
        names.map((name) => `<option value="${name}">${name}</option>`).join('');
      if (section !== 'todo' && !names.includes(section)) section = 'todo';
      sectionSelect.value = section;
      modeSelect.value = mode;
      searchInput.value = query;
      pendingInput.checked = onlyPending;

      const rows = translationRows(ctx.store.get().i18n, { lang, mode, section, query, onlyPending });
      rowsBox.innerHTML = '';
      const groups = new Map();
      rows.forEach((row) => {
        if (!groups.has(row.section)) groups.set(row.section, []);
        groups.get(row.section).push(row);
      });

      groups.forEach((groupRows, name) => {
        const progress = sectionProgress(ctx.store.get().i18n, { lang, mode, section: name });
        const heading = document.createElement('h3');
        heading.dataset.section = name;
        heading.textContent = `${name} — ${progress.translated}/${progress.total}`;
        rowsBox.append(heading);

        const actions = document.createElement('div');
        actions.className = 'toolbar';
        const copyAll = document.createElement('button');
        copyAll.type = 'button';
        copyAll.textContent = 'Copiar todo de ES';
        copyAll.addEventListener('click', () => {
          ctx.store.update(
            'i18n',
            (i18n) => {
              groupRows.forEach((row) => setAtPath(i18n[lang], row.path, row.es));
            },
            { label: 'Copiar ES' }
          );
          draw();
        });
        actions.append(copyAll);
        if (lang === 'pt') {
          const copyEn = document.createElement('button');
          copyEn.type = 'button';
          copyEn.textContent = 'Copiar EN → PT';
          copyEn.addEventListener('click', () => {
            ctx.store.update(
              'i18n',
              (i18n) => {
                groupRows
                  .filter((row) => row.pending)
                  .forEach((row) => {
                    const value = getAtPath(i18n.en, row.path);
                    if (typeof value === 'string' && value.trim()) {
                      setAtPath(i18n.pt, row.path, value);
                    }
                  });
              },
              { label: 'Copiar EN → PT' }
            );
            draw();
          });
          actions.append(copyEn);
        }
        rowsBox.append(actions);

        groupRows.forEach((row) => {
          const field = textField({
            label: row.path,
            value: row.value,
            multiline: row.es.length > 80,
            reference: row.es,
            onCopy: () => row.es,
            path: row.path,
            onLive: ctx.previewText,
            onFocus: () => ctx.highlightPreview?.(row.path),
            onChange: (value) => {
              ctx.store.update(
                'i18n',
                (i18n) => setAtPath(i18n[lang], row.path, value),
                { label: 'Editar traducción' }
              );
              refreshProgress();
            },
          });
          const aiRow = document.createElement('button');
          aiRow.type = 'button';
          aiRow.textContent = 'Traducir con IA';
          aiRow.addEventListener('click', () => {
            translateWithConfirm({
              texts: [row.es],
              target: lang.toUpperCase(),
              api: ctx.api,
              store: ctx.store,
              apply: (i18n, translations) => {
                if (translations[0]) setAtPath(i18n[lang], row.path, translations[0]);
              },
              onDone: (error) => {
                if (error) ctx.toast(`No se pudo traducir: ${error.message}`);
                else {
                  ctx.toast('Texto traducido.', {
                    actionLabel: 'Deshacer',
                    timeout: 5000,
                    onAction: () => ctx.undoLast(),
                  });
                }
                draw();
              },
            });
          });
          rowsBox.append(field, aiRow);
        });
      });

      if (!rows.length) {
        const empty = document.createElement('p');
        empty.className = 'hint';
        empty.textContent = 'No hay traducciones que coincidan.';
        rowsBox.append(empty);
      }
    }

    modeSelect.addEventListener('change', () => {
      mode = modeSelect.value;
      section = 'todo';
      draw();
    });
    sectionSelect.addEventListener('change', () => {
      section = sectionSelect.value;
      draw();
    });
    searchInput.addEventListener('input', () => {
      query = searchInput.value;
      draw();
    });
    pendingInput.addEventListener('change', () => {
      onlyPending = pendingInput.checked;
      draw();
    });

    function translateBatch(target) {
      const rows = translationRows(ctx.store.get().i18n, {
        lang: target.toLowerCase(),
        mode,
        section,
        onlyPending: true,
        query: '',
      });
      if (!rows.length) {
        ctx.toast(`No hay traducciones pendientes en ${target}.`);
        return;
      }
      translateWithConfirm({
        texts: rows.map((row) => row.es),
        target,
        api: ctx.api,
        store: ctx.store,
        apply: (i18n, translations) => {
          rows.forEach((row, index) => {
            if (translations[index]) setAtPath(i18n[target.toLowerCase()], row.path, translations[index]);
          });
        },
        onDone: (error) => {
          if (error) ctx.toast(`No se pudo traducir: ${error.message}`);
          else {
            ctx.toast('Traducción aplicada.', {
              actionLabel: 'Deshacer',
              timeout: 5000,
              onAction: () => ctx.undoLast(),
            });
          }
          draw();
        },
      });
    }
    root.querySelector('#ai-translate-en').addEventListener('click', () => translateBatch('EN'));
    root.querySelector('#ai-translate-pt').addEventListener('click', () => translateBatch('PT'));

    root.querySelector('#ai-translate-all').addEventListener('click', () => {
      const i18n = ctx.store.get().i18n;
      const pending = {
        EN: collectPendingTexts(i18n, 'en'),
        PT: collectPendingTexts(i18n, 'pt'),
      };
      const total = pending.EN.texts.length + pending.PT.texts.length;
      if (!total) {
        ctx.toast('No hay traducciones pendientes en EN ni en PT.');
        return;
      }
      const dialog = document.createElement('dialog');
      dialog.innerHTML = `<h3>Traducir todo lo pendiente</h3>
        <p class="warn">DeepL traducirá ${pending.EN.texts.length} textos pendientes en INGLÉS y ${pending.PT.texts.length} en PORTUGUÉS. Esto puede tener coste.</p>
        <menu><button value="cancel">Cancelar</button><button id="ai-all-go" type="button" class="primary">Traducir pendientes</button></menu>`;
      document.body.append(dialog);
      dialog.querySelector('button[value=cancel]').addEventListener('click', () => dialog.close());
      dialog.addEventListener('close', () => dialog.remove());
      dialog.querySelector('#ai-all-go').addEventListener('click', async () => {
        const button = dialog.querySelector('#ai-all-go');
        button.disabled = true;
        try {
          const results = {};
          for (const lang of ['EN', 'PT']) {
            const { texts } = pending[lang];
            results[lang] = texts.length
              ? (await ctx.api.aiTranslate(texts, lang)).translations
              : [];
          }
          ['EN', 'PT'].forEach((lang) => {
            const code = lang.toLowerCase();
            const { paths } = pending[lang];
            if (!paths.length) return;
            ctx.store.update(
              'i18n',
              (next) => {
                paths.forEach((path, index) => {
                  if (results[lang][index]) setAtPath(next[code], path, results[lang][index]);
                });
              },
              { label: `Traducir pendientes ${lang}` }
            );
          });
          dialog.close();
          ctx.toast('Traducciones pendientes aplicadas.', {
            actionLabel: 'Deshacer',
            timeout: 5000,
            onAction: () => ctx.undoLast(),
          });
          draw();
        } catch (error) {
          dialog.close();
          ctx.toast(`No se pudo traducir: ${error.message}`);
        }
      });
      dialog.showModal();
    });

    draw();
  },
};
