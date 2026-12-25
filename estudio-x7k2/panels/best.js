import { addCase, removeCase, moveCase, duplicateCase, slugifyClient, uniqueSlugClient } from '../ops.js';
import { siteUrl } from '../site-url.js';
import { consumeFocus, highlight } from '../focus.js';
import { languageTabs, textField, chipsField, copySectionFromEs } from '../fields.js';
import { openPicker } from '../pickers.js';

export default {
  label: 'Mejores',
  keys: ['bestWorks', 'i18n'],
  mount(root, ctx) {
    let lang = ctx.ui.lang('mejores', 'es');
    const state = () => ctx.store.get();

    root.innerHTML = `
      <h2>Mejores trabajos</h2>
      <div id="lang"></div>
      <div class="toolbar"><button id="add-case" type="button">Añadir caso</button></div>
      <div id="cases"></div>
    `;
    const langBox = root.querySelector('#lang');
    const list = root.querySelector('#cases');

    function render() {
      langBox.innerHTML = '';
      langBox.append(
        languageTabs(lang, (next) => {
          lang = next;
          ctx.ui.setLang('mejores', next);
          render();
        })
      );
      if (lang !== 'es') {
        const copyAll = document.createElement('button');
        copyAll.type = 'button';
        copyAll.textContent = 'Copiar todo desde ES';
        copyAll.addEventListener('click', () => {
          copySectionFromEs(ctx, state().i18n, lang, ['best']);
          render();
        });
        langBox.append(copyAll);
      }
      list.innerHTML = '';
      state().bestWorks.forEach((item, index) => {
        const copy = state().i18n[lang].best.items[item.id] ?? {};
        const esCopy = state().i18n.es.best.items[item.id] ?? {};
        const details = document.createElement('details');
        details.className = 'service-editor';
        details.dataset.id = item.id;
        details.open = index === 0;
        const summary = document.createElement('summary');
        summary.textContent = `${String(index + 1).padStart(2, '0')} · ${copy.title ?? item.id}`;
        const body = document.createElement('div');
        body.className = 'service-body';

        const preview = document.createElement('img');
        preview.src = siteUrl(`/img/works/${item.slug}-480.webp`);
        preview.alt = '';
        preview.loading = 'lazy';
        preview.className = 'case-preview';
        body.append(preview);

        const chooseImage = document.createElement('button');
        chooseImage.type = 'button';
        chooseImage.className = 'button';
        chooseImage.textContent = 'Elegir foto de la biblioteca';
        chooseImage.addEventListener('click', () => {
          openPicker({
            ctx,
            mode: 'images',
            multiple: false,
            title: `Foto del caso ${copy.title ?? item.id}`,
            onSelect: (images) => {
              if (!images.length) return;
              ctx.store.update('bestWorks', (cases) => {
                cases[index].slug = images[0].slug;
              });
              render();
            },
          });
        });
        body.append(chooseImage);

        body.append(
          textField({
            label: `Título (${lang.toUpperCase()})`,
            value: copy.title ?? '',
            path: `best.items.${item.id}.title`,
            onLive: ctx.previewText,
            reference: lang === 'es' ? '' : esCopy.title ?? '',
            onCopy: lang === 'es' ? null : () => esCopy.title ?? '',
            onChange: (value) =>
              ctx.store.update('i18n', (i18n) => {
                i18n[lang].best.items[item.id].title = value;
              }),
          }),
          textField({
            label: 'Categoría',
            value: copy.category ?? '',
            path: `best.items.${item.id}.category`,
            onLive: ctx.previewText,
            reference: lang === 'es' ? '' : esCopy.category ?? '',
            onCopy: lang === 'es' ? null : () => esCopy.category ?? '',
            onChange: (value) =>
              ctx.store.update('i18n', (i18n) => {
                i18n[lang].best.items[item.id].category = value;
              }),
          }),
          textField({
            label: 'Cliente',
            value: copy.client ?? '',
            reference: lang === 'es' ? '' : esCopy.client ?? '',
            onCopy: lang === 'es' ? null : () => esCopy.client ?? '',
            onChange: (value) =>
              ctx.store.update('i18n', (i18n) => {
                i18n[lang].best.items[item.id].client = value;
              }),
          }),
          textField({
            label: 'Descripción',
            value: copy.description ?? '',
            multiline: true,
            path: `best.items.${item.id}.description`,
            onLive: ctx.previewText,
            reference: lang === 'es' ? '' : esCopy.description ?? '',
            onCopy: lang === 'es' ? null : () => esCopy.description ?? '',
            onChange: (value) =>
              ctx.store.update('i18n', (i18n) => {
                i18n[lang].best.items[item.id].description = value;
              }),
          }),
          chipsField({
            label: 'Tags',
            values: copy.tags ?? [],
            path: `best.items.${item.id}.tags`,
            onLive: (path, values) =>
              values.forEach((value, index) => ctx.previewText(`${path}.${index}`, value)),
            reference: lang === 'es' ? null : esCopy.tags ?? [],
            onCopy: lang === 'es' ? null : () => esCopy.tags ?? [],
            onChange: (values) =>
              ctx.store.update('i18n', (i18n) => {
                i18n[lang].best.items[item.id].tags = values;
              }),
          }),
          textField({
            label: 'Año',
            value: item.year,
            onChange: (value) =>
              ctx.store.update('bestWorks', (cases) => {
                cases[index].year = value;
              }),
          })
        );

        const actions = document.createElement('div');
        actions.className = 'card__actions';
        const up = document.createElement('button');
        up.type = 'button';
        up.textContent = '↑';
        up.disabled = index === 0;
        up.addEventListener('click', () => {
          ctx.store.updateMany(['bestWorks'], (next) => moveCase(next, index, index - 1));
          render();
        });
        const down = document.createElement('button');
        down.type = 'button';
        down.textContent = '↓';
        down.disabled = index === state().bestWorks.length - 1;
        down.addEventListener('click', () => {
          ctx.store.updateMany(['bestWorks'], (next) => moveCase(next, index, index + 1));
          render();
        });
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = 'Eliminar caso';
        remove.addEventListener('click', () => {
          ctx.store.updateMany(['bestWorks', 'i18n'], (next) => removeCase(next, item.id), {
            label: 'Quitar caso',
          });
          render();
          ctx.toast(`Caso ${item.id} quitado.`, {
            actionLabel: 'Deshacer',
            timeout: 5000,
            onAction: () => ctx.undoLast(),
          });
        });
        const duplicate = document.createElement('button');
        duplicate.type = 'button';
        duplicate.className = 'duplicate';
        duplicate.textContent = 'Duplicar';
        duplicate.addEventListener('click', () => {
          const newId = uniqueSlugClient(
            `${item.id}-copia`,
            new Set(state().bestWorks.map((entry) => entry.id))
          );
          ctx.store.updateMany(['bestWorks', 'i18n'], (next) => duplicateCase(next, item.id, newId));
          render();
          ctx.toast(`Caso ${newId} creado.`, {
            actionLabel: 'Deshacer',
            timeout: 5000,
            onAction: () => ctx.undoLast(),
          });
        });
        actions.append(up, down, duplicate, remove);
        body.append(actions);

        details.append(summary, body);
        list.append(details);
      });

      const target = consumeFocus('mejores');
      if (target?.type === 'case') {
        const editor = [...list.querySelectorAll('.service-editor')].find(
          (element) => element.dataset.id === target.id
        );
        if (editor) {
          editor.open = true;
          highlight(editor);
        }
      }
    }

    root.querySelector('#add-case').addEventListener('click', () => {
      const title = prompt('Título del caso en español:');
      if (!title) return;
      const rawId = prompt('Id corto (minúsculas, sin espacios):', 'caso-nuevo');
      if (!rawId) return;
      const id = uniqueSlugClient(
        slugifyClient(rawId) || 'caso',
        new Set(state().bestWorks.map((item) => item.id))
      );
      openPicker({
        ctx,
        mode: 'images',
        multiple: false,
        title: 'Foto del nuevo caso',
        onSelect: (images) => {
          if (!images.length) return;
          const slug = images[0].slug;
          const year = prompt('Año:', '2025') || '2025';
          const category = prompt('Categoría:', 'Proyecto') || 'Proyecto';
          const client = prompt('Cliente:', 'Proyecto personal') || 'Proyecto personal';
          const rawTags = prompt('Tags separados por comas:', 'Caso, Proyecto, 2025') || '';
          const tags = rawTags
            .split(',')
            .map((tag) => tag.trim())
            .filter(Boolean)
            .slice(0, 3);
          while (tags.length < 3) tags.push('Proyecto');
          ctx.store.updateMany(['bestWorks', 'i18n'], (next) => {
            addCase(next, {
              id,
              slug,
              year,
              title,
              category,
              client,
              description: title,
              tags,
            });
          });
          render();
        },
      });
    });

    render();
  },
};
