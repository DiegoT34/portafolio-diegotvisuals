import { siteUrl } from '../site-url.js';
import {
  addCategory,
  addGalleryItem,
  removeGalleryItem,
  moveGalleryItem,
  swapGalleryItems,
  moveCategory,
  setBulkAlts,
  removeGalleryItems,
  setGalleryCategory,
  slugifyClient,
} from '../ops.js';
import { filterWorkItems, workUsageMap } from '../work-filters.js';
import { windowedRange } from '../virtual-list.js';
import { consumeFocus, highlight } from '../focus.js';
import { languageTabs, textField, titleField } from '../fields.js';
import { openPicker } from '../pickers.js';

const LANGS = ['es', 'en', 'pt'];

export default {
  label: 'Trabajo',
  keys: ['works', 'i18n'],
  mount(root, ctx) {
    let filter = ctx.ui.filter('work', 'todo');
    let sysFilter = ctx.ui.filter('workSysFilter', '');
    if (filter.startsWith('sys:')) {
      sysFilter = filter;
      filter = 'todo';
      ctx.ui.setFilter('work', filter);
      ctx.ui.setFilter('workSysFilter', sysFilter);
    }
    let query = ctx.ui.filter('workQuery', '');
    let view = ctx.ui.filter('workView', 'grid');
    const selected = new Set();
    const state = () => ctx.store.get();
    const catLabel = (id) => state().i18n.es.work.categories?.[id] ?? id;

    const visibleItems = () => {
      const altTexts = Object.fromEntries(
        workItems().map((item) => [
          item.slug,
          LANGS.map((lang) => state().i18n[lang].worksAlts?.[item.slug] ?? '').join(' '),
        ])
      );
      return filterWorkItems({
        items: workItems(),
        altTexts,
        usageMap: workUsageMap(state()),
        filter,
        sysFilter,
        query,
      });
    };

    root.innerHTML = `
      <h2>Trabajo</h2>
      <div class="toolbar">
        <label class="upload">Añadir fotos<input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden></label>
        <input id="work-search" type="text" placeholder="Buscar por slug o alt…" aria-label="Buscar fotos" autocomplete="off" />
        <button id="view-grid" type="button">Cuadrícula</button>
        <button id="view-table" type="button">Tabla</button>
        <button id="add-library" type="button">Desde biblioteca</button>
        <button id="select-all" type="button">Seleccionar todo</button>
        <button id="clear-selection" type="button">Limpiar</button>
        <button id="bulk-alt" type="button">Alt en lote</button>
        <button id="remove-selected" type="button">Quitar seleccionadas</button>
        <select id="bulk-cat"></select>
        <button id="apply-cat" type="button">Aplicar categoría</button>
        <span id="selection" class="hint"></span>
      </div>
      <div class="filters" id="filters"></div>
      <div class="work-scroller" id="work-scroller"><div class="grid" id="grid"></div></div>
      <p class="hint">Arrastra una foto sobre otra para intercambiarlas. Alt + flechas también reordena.</p>
      <h3>Textos de la sección</h3>
      <div id="work-texts"></div>
      <h3>Categorías</h3>
      <div class="toolbar">
        <input id="new-cat-name" type="text" placeholder="Nueva categoría" aria-label="Nombre de la nueva categoría" autocomplete="off" />
        <button id="create-cat" type="button">Crear categoría</button>
        <span id="new-cat-slug" class="hint"></span>
      </div>
      <p class="hint">El identificador se genera solo. El nombre se copia a ES, EN y PT; luego puedes traducirlo en los campos de abajo. Arrastra ⠿ o usa Alt+↑/↓ para cambiar el orden; Todo queda siempre primero.</p>
      <div id="work-categories"></div>
    `;

    const grid = root.querySelector('#grid');
    const scroller = root.querySelector('#work-scroller');
    const filters = root.querySelector('#filters');
    const texts = root.querySelector('#work-texts');
    const categories = root.querySelector('#work-categories');
    const bulkCat = root.querySelector('#bulk-cat');
    const newCatName = root.querySelector('#new-cat-name');
    const newCatSlug = root.querySelector('#new-cat-slug');

    function workItems() {
      return state().works.items;
    }

    function renderFilters() {
      filters.innerHTML = state()
        .works.categories.map(
          (category) =>
            `<button type="button" data-filter="${category.id}" class="${filter === category.id ? 'is-active' : ''}">${catLabel(category.id)}</button>`
        )
        .join('');
      const chips = [
        ['sys:missing-alt', 'Sin alt'],
        ['sys:unused', 'Sin usar'],
        ['sys:duplicates', 'Duplicados'],
      ];
      filters.insertAdjacentHTML(
        'beforeend',
        chips
          .map(
            ([id, label]) =>
              `<button type="button" data-filter="${id}" class="${sysFilter === id ? 'is-active' : ''}">${label}</button>`
          )
          .join('')
      );
      filters.querySelectorAll('button').forEach((button) => {
        button.addEventListener('click', () => {
          const id = button.dataset.filter;
          if (id.startsWith('sys:')) {
            sysFilter = sysFilter === id ? '' : id;
            ctx.ui.setFilter('workSysFilter', sysFilter);
          } else {
            filter = id;
            ctx.ui.setFilter('work', filter);
          }
          render();
        });
      });
    }

    function renderBulkCategories(preferred = bulkCat.value) {
      bulkCat.innerHTML = state()
        .works.categories.map(
          (category) => `<option value="${category.id}">${catLabel(category.id)}</option>`
        )
        .join('');
      if (preferred && state().works.categories.some((category) => category.id === preferred)) {
        bulkCat.value = preferred;
      }
    }

    function renderCards(items) {
      return items
        .map(
          (item) => `
        <article class="card" draggable="true" tabindex="0" data-slug="${item.slug}">
          <img src="${siteUrl(`/img/works/${item.slug}-480.webp`)}" alt="" loading="lazy" />
          <div class="card__meta">
            <strong>${item.slug}</strong>
            <span>${catLabel(item.cat)}</span>
          </div>
          <div class="card__actions">
            <button type="button" data-alt="${item.slug}">Alt</button>
            <button type="button" data-remove="${item.slug}">Quitar</button>
          </div>
        </article>
      `
        )
        .join('');
    }

    function renderRows(items) {
      const usages = workUsageMap(state());
      const headers = ['Foto', 'Categoría', 'Alt', 'Usos', 'Acciones'];
      return `<table class="work-table">
        <thead><tr>${headers.map((header) => `<th>${header}</th>`).join('')}</tr></thead>
        <tbody>${items
          .map((item) => {
            const usage = usages[item.slug] ?? { gallery: 0, services: [], cases: [] };
            return `<tr data-slug="${item.slug}" tabindex="0" class="${selected.has(item.slug) ? 'is-selected' : ''}">
              <td><img src="${siteUrl(`/img/works/${item.slug}-480.webp`)}" alt="" loading="lazy" /><span>${item.slug}</span></td>
              <td>${catLabel(item.cat)}</td>
              <td class="work-table__alt"></td>
              <td>${usage.gallery} galería · ${usage.services.length} servicios · ${usage.cases.length} casos</td>
              <td><button type="button" data-alt="${item.slug}">Alt</button><button type="button" data-remove="${item.slug}">Quitar</button></td>
            </tr>`;
          })
          .join('')}</tbody>
      </table>`;
    }

    function render({ chrome = true } = {}) {
      const items = visibleItems();
      const scrollTop = scroller.scrollTop ?? 0;
      const height = scroller.clientHeight || 600;
      const itemHeight = view === 'table' ? 62 : 210;
      const columns =
        view === 'grid'
          ? Math.max(1, Math.floor((grid.clientWidth || root.clientWidth || 800) / 184))
          : 1;
      const { start, end } = windowedRange({
        total: items.length,
        scrollTop,
        height,
        itemHeight,
        columns,
      });
      const rowsBefore = view === 'table' ? start : Math.floor(start / columns);
      const rowsAfter =
        view === 'table' ? items.length - end : Math.ceil((items.length - end) / columns);
      grid.style.paddingTop = `${rowsBefore * itemHeight}px`;
      grid.style.paddingBottom = `${Math.max(0, rowsAfter) * itemHeight}px`;
      const slice = items.slice(start, end);
      grid.className = view === 'table' ? 'work-table-wrap' : 'grid';
      grid.innerHTML = view === 'table' ? renderRows(slice) : renderCards(slice);
      bindCards();
      if (chrome) {
        renderFilters();
        renderBulkCategories();
      }

      const target = consumeFocus('trabajo');
      if (target?.type === 'photo') {
        if (filter !== 'todo' || sysFilter) {
          filter = 'todo';
          sysFilter = '';
          ctx.ui.setFilter('work', filter);
          ctx.ui.setFilter('workSysFilter', sysFilter);
          render();
        }
        const card = [...grid.querySelectorAll('[data-slug]')].find(
          (element) => element.dataset.slug === target.id
        );
        highlight(card);
      }
      applyCursor();
      selectionLabel();
    }

    function bindCards() {
      grid.querySelectorAll('[data-slug]').forEach((card) => {
        card.classList.toggle('is-selected', selected.has(card.dataset.slug));
        const altCell = card.querySelector('.work-table__alt');
        if (altCell) {
          altCell.append(
            textField({
              label: '',
              value: state().i18n.es.worksAlts?.[card.dataset.slug] ?? '',
              rule: 'required',
              onChange: (value) => {
                ctx.store.update('i18n', (i18n) => {
                  if (!i18n.es.worksAlts) i18n.es.worksAlts = {};
                  i18n.es.worksAlts[card.dataset.slug] = value;
                });
              },
            })
          );
        }
        card.addEventListener('dragstart', (event) => {
          event.dataTransfer.setData('text/plain', card.dataset.slug);
        });
        card.addEventListener('dragover', (event) => event.preventDefault());
        card.addEventListener('drop', (event) => {
          event.preventDefault();
          const from = workItems().findIndex(
            (item) => item.slug === event.dataTransfer.getData('text/plain')
          );
          const to = workItems().findIndex((item) => item.slug === card.dataset.slug);
          if (from < 0 || to < 0 || from === to) return;
          ctx.store.updateMany(['works'], (next) => swapGalleryItems(next, from, to));
          render();
        });
        card.addEventListener('keydown', (event) => {
          if (!event.altKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
          event.preventDefault();
          const from = workItems().findIndex((item) => item.slug === card.dataset.slug);
          const to = event.key === 'ArrowLeft' ? from - 1 : from + 1;
          if (to < 0 || to >= workItems().length) return;
          ctx.store.updateMany(['works'], (next) => moveGalleryItem(next, from, to));
          render();
        });
        card.querySelector('[data-remove]').addEventListener('click', () => {
          removeOne(card.dataset.slug);
        });
        card.querySelector('[data-alt]').addEventListener('click', () => openAlt(card.dataset.slug));
        card.addEventListener('click', (event) => {
          if (event.target.closest('button')) return;
          selected.has(card.dataset.slug)
            ? selected.delete(card.dataset.slug)
            : selected.add(card.dataset.slug);
          root.querySelector('#selection').textContent = `${selected.size} seleccionadas`;
          card.classList.toggle('is-selected');
        });
        card.addEventListener('mouseover', (event) => showHover(card.dataset.slug, event));
        card.addEventListener('mousemove', moveHover);
        card.addEventListener('mouseout', hideHover);
      });
    }

    let hoverNode = null;
    function showHover(slug, event) {
      const existing = document.querySelector('#work-hover');
      if (existing) existing.remove();
      hoverNode = document.createElement('div');
      hoverNode.id = 'work-hover';
      hoverNode.innerHTML = '<img alt="" />';
      document.body.append(hoverNode);
      hoverNode.querySelector('img').src = siteUrl(`/img/works/${slug}-480.webp`);
      hoverNode.hidden = false;
      moveHover(event);
    }
    function moveHover(event) {
      if (!hoverNode) return;
      hoverNode.style.left = `${Math.min(event.clientX + 16, innerWidth - 280)}px`;
      hoverNode.style.top = `${Math.min(event.clientY + 16, innerHeight - 220)}px`;
    }
    function hideHover() {
      if (hoverNode) hoverNode.hidden = true;
    }

    function openAlt(slug) {
      let lang = 'es';
      const dialog = document.createElement('dialog');
      dialog.innerHTML = `<form method="dialog"><h3>Alt de ${slug}</h3><div id="tabs"></div><div id="field"></div><menu><button value="cancel">Cerrar</button></menu></form>`;
      root.append(dialog);
      const tabs = dialog.querySelector('#tabs');
      const field = dialog.querySelector('#field');
      const draw = () => {
        tabs.innerHTML = '';
        tabs.append(
          languageTabs(lang, (next) => {
            lang = next;
            draw();
          })
        );
        field.innerHTML = '';
        const esValue = state().i18n.es.worksAlts?.[slug] ?? '';
        field.append(
          textField({
            label: `Texto alternativo (${lang.toUpperCase()})`,
            value: state().i18n[lang].worksAlts?.[slug] ?? '',
            multiline: true,
            path: `worksAlts.${slug}`,
            onLive: ctx.previewText,
            reference: lang === 'es' ? '' : esValue,
            onCopy: lang === 'es' ? null : () => esValue,
            onChange: (value) => {
              ctx.store.update('i18n', (i18n) => {
                if (!i18n[lang].worksAlts) i18n[lang].worksAlts = {};
                i18n[lang].worksAlts[slug] = value;
              });
            },
          })
        );
      };
      draw();
      dialog.addEventListener('close', () => dialog.remove());
      dialog.showModal();
    }

    function drawSectionTexts() {
      let lang = 'es';
      const draw = () => {
        texts.innerHTML = '';
        texts.append(
          languageTabs(lang, (next) => {
            lang = next;
            draw();
          })
        );
        const esWork = state().i18n.es.work;
        const group = document.createElement('div');
        group.append(
          textField({
            label: 'Etiqueta',
            value: state().i18n[lang].work.eyebrow,
            path: 'work.eyebrow',
            onLive: ctx.previewText,
            reference: lang === 'es' ? '' : esWork.eyebrow,
            onCopy: lang === 'es' ? null : () => esWork.eyebrow,
            onChange: (value) =>
              ctx.store.update('i18n', (i18n) => {
                i18n[lang].work.eyebrow = value;
              }),
          }),
          titleField({
            label: 'Título',
            value: state().i18n[lang].work.titleHtml,
            path: 'work.titleHtml',
            onLive: ctx.previewText,
            reference: lang === 'es' ? '' : esWork.titleHtml,
            onCopy: lang === 'es' ? null : () => esWork.titleHtml,
            onChange: (value) =>
              ctx.store.update('i18n', (i18n) => {
                i18n[lang].work.titleHtml = value;
              }),
          }),
          textField({
            label: 'Párrafo de entrada',
            value: state().i18n[lang].work.lead,
            multiline: true,
            path: 'work.lead',
            onLive: ctx.previewText,
            reference: lang === 'es' ? '' : esWork.lead,
            onCopy: lang === 'es' ? null : () => esWork.lead,
            onChange: (value) =>
              ctx.store.update('i18n', (i18n) => {
                i18n[lang].work.lead = value;
              }),
          }),
          textField({
            label: 'Nota',
            value: state().i18n[lang].work.note,
            multiline: true,
            path: 'work.note',
            onLive: ctx.previewText,
            reference: lang === 'es' ? '' : esWork.note,
            onCopy: lang === 'es' ? null : () => esWork.note,
            onChange: (value) =>
              ctx.store.update('i18n', (i18n) => {
                i18n[lang].work.note = value;
              }),
          })
        );
        texts.append(group);
      };
      draw();
    }

    let dragId = '';

    function clearDropMarks() {
      categories
        .querySelectorAll('.drop-before, .drop-after')
        .forEach((element) => element.classList.remove('drop-before', 'drop-after'));
    }

    function moveCategoryTo(id, to) {
      const list = state().works.categories;
      const from = list.findIndex((category) => category.id === id);
      if (from < 1 || to < 1 || to >= list.length || from === to) return false;
      ctx.store.updateMany(['works'], (next) => moveCategory(next, from, to), {
        label: 'Reordenar categoría',
      });
      return true;
    }

    function drawCategories({ focusId = '' } = {}) {
      categories.innerHTML = '';
      dragId = '';
      state().works.categories.forEach((category) => {
        const group = document.createElement('fieldset');
        group.className = 'field cat-group';
        group.dataset.catId = category.id;

        const legend = document.createElement('legend');
        const name = document.createElement('span');
        name.textContent = category.id;

        if (category.id === 'todo') {
          const grip = document.createElement('span');
          grip.className = 'cat-grip is-fixed';
          grip.textContent = '⠿';
          grip.title = 'Todo se mantiene siempre primero';
          grip.setAttribute('aria-hidden', 'true');
          legend.append(grip, name);
        } else {
          const grip = document.createElement('span');
          grip.className = 'cat-grip';
          grip.draggable = true;
          grip.tabIndex = 0;
          grip.setAttribute('role', 'button');
          grip.textContent = '⠿';
          grip.title = 'Arrastra o Alt+↑/↓ para reordenar';
          grip.setAttribute('aria-label', `Mover categoría ${catLabel(category.id)}`);
          grip.setAttribute('aria-keyshortcuts', 'Alt+ArrowUp Alt+ArrowDown');
          grip.addEventListener('dragstart', (event) => {
            dragId = category.id;
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/plain', category.id);
            event.dataTransfer.setDragImage(group, 24, 18);
            setTimeout(() => group.classList.add('is-dragging'), 0);
          });
          grip.addEventListener('dragend', () => {
            dragId = '';
            group.classList.remove('is-dragging');
            clearDropMarks();
          });
          grip.addEventListener('keydown', (event) => {
            if (!event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
            event.preventDefault();
            const list = state().works.categories;
            const from = list.findIndex((item) => item.id === category.id);
            const to = from + (event.key === 'ArrowUp' ? -1 : 1);
            if (!moveCategoryTo(category.id, to)) return;
            drawCategories({ focusId: category.id });
            renderFilters();
            renderBulkCategories();
          });
          legend.append(grip, name);
        }

        group.addEventListener('dragover', (event) => {
          if (!dragId || dragId === category.id || category.id === 'todo') return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'move';
          const rect = group.getBoundingClientRect();
          const before = event.clientY < rect.top + rect.height / 2;
          clearDropMarks();
          group.classList.add(before ? 'drop-before' : 'drop-after');
        });
        group.addEventListener('dragleave', (event) => {
          if (group.contains(event.relatedTarget)) return;
          group.classList.remove('drop-before', 'drop-after');
        });
        group.addEventListener('drop', (event) => {
          if (!dragId || dragId === category.id || category.id === 'todo') return;
          event.preventDefault();
          const movedId = dragId;
          const rect = group.getBoundingClientRect();
          const before = event.clientY < rect.top + rect.height / 2;
          const list = state().works.categories;
          const target = list.findIndex((item) => item.id === category.id);
          let to = before ? target : target + 1;
          const from = list.findIndex((item) => item.id === movedId);
          if (from < to) to -= 1;
          dragId = '';
          group.classList.remove('drop-before', 'drop-after');
          clearDropMarks();
          if (!moveCategoryTo(movedId, to)) return;
          drawCategories();
          renderFilters();
          renderBulkCategories();
        });

        group.append(legend);
        LANGS.forEach((lang) => {
          group.append(
            textField({
              label: lang.toUpperCase(),
              value: state().i18n[lang].work.categories?.[category.id] ?? '',
              onChange: (value) => {
                ctx.store.update('i18n', (i18n) => {
                  if (!i18n[lang].work.categories) i18n[lang].work.categories = {};
                  i18n[lang].work.categories[category.id] = value;
                });
                renderFilters();
                renderBulkCategories();
              },
            })
          );
        });
        categories.append(group);
      });

      if (focusId) {
        const moved = [...categories.querySelectorAll('.cat-group')].find(
          (element) => element.dataset.catId === focusId
        );
        moved?.querySelector('.cat-grip')?.focus();
      }
    }

    function createCategory() {
      const label = newCatName.value.trim();
      if (!label) {
        ctx.toast('Escribe un nombre para la categoría.');
        newCatName.focus();
        return;
      }
      const id = slugifyClient(label);
      if (!id) {
        ctx.toast('Ese nombre no genera un identificador válido.');
        newCatName.focus();
        return;
      }
      if (state().works.categories.some((category) => category.id === id)) {
        ctx.toast(`Ya existe la categoría ${id}.`);
        newCatName.focus();
        return;
      }
      try {
        ctx.store.updateMany(['works', 'i18n'], (next) => addCategory(next, { id, label }), {
        label: 'Crear categoría',
      });
      } catch (error) {
        ctx.toast(error.message);
        return;
      }
      newCatName.value = '';
      newCatSlug.textContent = '';
      render();
      drawCategories();
      renderBulkCategories(id);
      bulkCat.focus();
      ctx.toast(`Categoría ${id} creada. Selecciona fotos y aplica la categoría.`, {
        actionLabel: 'Deshacer',
        timeout: 5000,
        onAction: () => ctx.undoLast(),
      });
    }

    newCatName.addEventListener('input', () => {
      const id = slugifyClient(newCatName.value);
      newCatSlug.textContent = id ? `id: ${id}` : '';
    });
    newCatName.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      createCategory();
    });
    root.querySelector('#create-cat').addEventListener('click', createCategory);

    root.querySelector('input[type=file]').addEventListener('change', async (event) => {
      const files = [...event.target.files];
      event.target.value = '';
      if (!files.length) return;
      const cat = filter === 'todo' ? 'retrato' : filter;
      const results = await Promise.allSettled(
        files.map((file) =>
          ctx.api.uploadImage(file).then(({ entry }) => {
            ctx.registerImage(entry);
            ctx.store.updateMany(['works', 'i18n'], (next) => {
              addGalleryItem(next, {
                slug: entry.slug,
                cat,
                altEs: file.name.replace(/\.[^.]+$/, ''),
              });
            });
          })
        )
      );
      render();
      const added = results.filter((result) => result.status === 'fulfilled').length;
      const failed = files.length - added;
      ctx.toast(
        failed ? `${added} foto(s) añadida(s) · ${failed} con error.` : `${added} foto(s) añadida(s).`
      );
    });

    root.querySelector('#add-library').addEventListener('click', () => {
      const cat = filter === 'todo' ? 'retrato' : filter;
      openPicker({
        ctx,
        mode: 'images',
        multiple: true,
        title: 'Añadir fotos desde la biblioteca',
        excludeSlugs: new Set(workItems().map((item) => item.slug)),
        onSelect: (images) => {
          if (!images.length) return;
          ctx.store.updateMany(['works', 'i18n'], (next) => {
            images.forEach((image) => {
              addGalleryItem(next, {
                slug: image.slug,
                cat,
                altEs: image.alt || image.slug,
              });
            });
          });
          render();
          ctx.toast(`${images.length} foto(s) añadida(s) desde la biblioteca.`);
        },
      });
    });

    root.querySelector('#apply-cat').addEventListener('click', () => {
      const cat = root.querySelector('#bulk-cat').value;
      ctx.store.updateMany(['works'], (next) => setGalleryCategory(next, [...selected], cat), {
        label: 'Aplicar categoría',
      });
      render();
    });

    function selectionLabel() {
      root.querySelector('#selection').textContent = `${selected.size} seleccionadas`;
    }

    root.querySelector('#select-all').addEventListener('click', () => {
      visibleItems().forEach((item) => selected.add(item.slug));
      render();
    });
    root.querySelector('#clear-selection').addEventListener('click', () => {
      selected.clear();
      render();
    });
    root.querySelector('#bulk-alt').addEventListener('click', () => {
      if (!selected.size) {
        ctx.toast('Selecciona al menos una foto.');
        return;
      }
      const dialog = document.createElement('dialog');
      dialog.innerHTML = `<form method="dialog">
        <h3>Alt en lote</h3>
        <label class="field"><span>Texto base</span><input id="base" type="text" placeholder="Sesión de bodas" /></label>
        <p class="hint" id="bulk-alt-preview"></p>
        <label class="filter"><input type="checkbox" id="copy" /> Copiar también a EN/PT</label>
        <menu><button value="cancel">Cancelar</button><button id="apply" type="button" class="primary">Aplicar</button></menu>
      </form>`;
      root.append(dialog);
      const base = dialog.querySelector('#base');
      const preview = dialog.querySelector('#bulk-alt-preview');
      base.addEventListener('input', () => {
        const text = base.value.trim();
        preview.textContent = text
          ? [1, 2, 3].map((n) => `${text} ${n}`).join(' · ')
          : '';
      });
      dialog.querySelector('#apply').addEventListener('click', () => {
        const text = base.value.trim();
        if (!text) {
          ctx.toast('Escribe un texto base.');
          base.focus();
          return;
        }
        const copy = dialog.querySelector('#copy').checked;
        const slugs = [...selected];
        ctx.store.updateMany(['i18n'], (next) => setBulkAlts(next, slugs, text, copy), {
          label: 'Alt en lote',
        });
        dialog.close();
        render();
        ctx.toast('Alts actualizados.', {
          actionLabel: 'Deshacer',
          timeout: 5000,
          onAction: () => ctx.undoLast(),
        });
      });
      dialog.addEventListener('close', () => dialog.remove());
      dialog.showModal();
      base.focus();
    });
    root.querySelector('#remove-selected').addEventListener('click', () => {
      if (!selected.size) {
        ctx.toast('Selecciona al menos una foto.');
        return;
      }
      const slugs = [...selected];
      ctx.store.updateMany(['works', 'i18n'], (next) => removeGalleryItems(next, slugs), {
        label: 'Quitar fotos',
      });
      selected.clear();
      render();
      ctx.toast(`${slugs.length} foto(s) quitadas.`, {
        actionLabel: 'Deshacer',
        timeout: 5000,
        onAction: () => ctx.undoLast(),
      });
    });

    const gridButton = root.querySelector('#view-grid');
    const tableButton = root.querySelector('#view-table');
    function syncViewButtons() {
      gridButton.classList.toggle('is-active', view === 'grid');
      tableButton.classList.toggle('is-active', view === 'table');
    }
    function setView(next) {
      view = next;
      ctx.ui.setFilter('workView', next);
      scroller.scrollTop = 0;
      syncViewButtons();
      render();
    }
    gridButton.addEventListener('click', () => setView('grid'));
    tableButton.addEventListener('click', () => setView('table'));
    syncViewButtons();

    const search = root.querySelector('#work-search');
    search.value = query;
    search.addEventListener('input', () => {
      query = search.value;
      ctx.ui.setFilter('workQuery', query);
      render();
    });

    function removeOne(slug) {
      ctx.store.updateMany(['works', 'i18n'], (next) => removeGalleryItem(next, slug), {
        label: 'Quitar foto',
      });
      selected.delete(slug);
      render();
      ctx.toast(`Foto ${slug} quitada.`, {
        actionLabel: 'Deshacer',
        timeout: 5000,
        onAction: () => ctx.undoLast(),
      });
    }

    let cursorIndex = 0;
    function applyCursor() {
      const items = visibleItems();
      grid.querySelectorAll('.is-cursor').forEach((element) => element.classList.remove('is-cursor'));
      const node = [...grid.querySelectorAll('[data-slug]')].find(
        (element) => element.dataset.slug === items[cursorIndex]?.slug
      );
      node?.classList.add('is-cursor');
    }
    function focusCursor() {
      const items = visibleItems();
      if (!items.length) return;
      cursorIndex = Math.min(cursorIndex, items.length - 1);
      let node = [...grid.querySelectorAll('[data-slug]')].find(
        (element) => element.dataset.slug === items[cursorIndex].slug
      );
      if (!node) {
        const itemHeight = view === 'table' ? 62 : 210;
        const columns = view === 'grid' ? Math.max(1, Math.floor((grid.clientWidth || 800) / 184)) : 1;
        scroller.scrollTop = Math.floor(cursorIndex / columns) * itemHeight;
        render();
        node = [...grid.querySelectorAll('[data-slug]')].find(
          (element) => element.dataset.slug === items[cursorIndex].slug
        );
      }
      grid.querySelectorAll('.is-cursor').forEach((element) => element.classList.remove('is-cursor'));
      if (node) {
        node.classList.add('is-cursor');
        node.scrollIntoView({ block: 'nearest' });
      }
    }

    if (ctx.workKeydown) document.removeEventListener('keydown', ctx.workKeydown);
    ctx.workKeydown = (event) => {
      if (ctx.currentPanel() !== 'trabajo') return;
      if (event.target.closest('input, textarea, select, [contenteditable]')) return;
      if (document.querySelector('dialog[open]')) return;
      const items = visibleItems();
      if (!items.length) return;
      const key = event.key.toLowerCase();
      if (key === 'j') cursorIndex = Math.min(cursorIndex + 1, items.length - 1);
      else if (key === 'k') cursorIndex = Math.max(cursorIndex - 1, 0);
      else if (key === 'enter') {
        event.preventDefault();
        openAlt(items[cursorIndex].slug);
        return;
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        removeOne(items[cursorIndex].slug);
        focusCursor();
        return;
      } else if (/^[1-9]$/.test(key)) {
        const cat = state().works.categories.filter((item) => item.id !== 'todo')[Number(key) - 1];
        if (!cat) return;
        ctx.store.updateMany(['works'], (next) =>
          setGalleryCategory(next, [items[cursorIndex].slug], cat.id)
        );
        render();
        focusCursor();
        return;
      } else return;
      event.preventDefault();
      focusCursor();
    };
    document.addEventListener('keydown', ctx.workKeydown);

    let scrollFrame = 0;
    scroller.addEventListener('scroll', () => {
      const active = document.activeElement;
      if (grid.contains(active) && ['INPUT', 'TEXTAREA'].includes(active.tagName)) return;
      if (scrollFrame) return;
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0;
        render({ chrome: false });
      });
    });

    render();
    drawSectionTexts();
    drawCategories();
  },
};
