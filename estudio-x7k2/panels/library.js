import { siteUrl } from '../site-url.js';
import {
  addGalleryItem,
  countPhotoUsages,
  replacePhotoReferences,
  addCategory,
  slugifyClient,
} from '../ops.js';
import { requestFocus } from '../focus.js';

export default {
  label: 'Biblioteca',
  keys: [],
  async mount(root, ctx) {
    root.innerHTML = `
      <h2>Biblioteca</h2>
      <p class="hint">Añade imágenes aquí para reutilizarlas en la galería, servicios o casos.</p>
      <label class="upload">Añadir imágenes<input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden></label>
      <input id="replace-file" type="file" accept="image/jpeg,image/png,image/webp" hidden />
      <label class="filter"><input type="checkbox" id="only-unused" /> Solo sin usar</label>
      <div class="grid" id="library"></div>
    `;
    const grid = root.querySelector('#library');
    const onlyUnusedInput = root.querySelector('#only-unused');
    onlyUnusedInput.checked = Boolean(ctx.ui.filter('libraryOnlyUnused', false));
    onlyUnusedInput.addEventListener('change', () => {
      ctx.ui.setFilter('libraryOnlyUnused', onlyUnusedInput.checked);
      renderLibrary();
    });

    root.querySelector('input[type=file]').addEventListener('change', async (event) => {
      const files = [...event.target.files];
      event.target.value = '';
      if (!files.length) return;
      const results = await Promise.allSettled(
        files.map((file) =>
          ctx.api.uploadImage(file).then(({ entry }) => {
            ctx.registerImage(entry);
          })
        )
      );
      await renderLibrary();
      const added = results.filter((result) => result.status === 'fulfilled').length;
      const failed = files.length - added;
      ctx.toast(
        failed
          ? `${added} imagen(es) añadidas · ${failed} con error (ver panel de subidas).`
          : `${added} imagen(es) añadidas a la biblioteca.`
      );
    });

    async function renderLibrary() {
      const { library } = await ctx.api.load();
      const state = ctx.store.get();
      const unsaved = ctx.store.dirty();
      const onlyUnused = onlyUnusedInput.checked;
      const categoryIds = state.works.categories.map((category) => category.id);
      const usageEntriesOf = (image) => {
        const entries = [];
        if (state.works.items.some((item) => item.slug === image.slug)) {
          entries.push({
            label: 'Galería',
            panel: 'trabajo',
            target: { type: 'photo', id: image.slug },
            thumb: siteUrl(`/img/works/${image.slug}-480.webp`),
          });
        }
        state.services.forEach((service) => {
          if (service.media?.some((media) => media.slug === image.slug)) {
            entries.push({
              label: `Servicio · ${state.i18n.es.services.items[service.id]?.title ?? service.id}`,
              panel: 'servicios',
              target: { type: 'service', id: service.id },
              thumb: service.media?.find((media) => media.type === 'image')?.slug
                ? siteUrl(`/img/works/${service.media.find((media) => media.type === 'image').slug}-480.webp`)
                : siteUrl(`/video/${service.media?.[0]?.poster ?? ''}`),
            });
          }
        });
        state.bestWorks.forEach((item) => {
          if (item.slug === image.slug) {
            entries.push({
              label: `Caso · ${state.i18n.es.best.items[item.id]?.title ?? item.id}`,
              panel: 'mejores',
              target: { type: 'case', id: item.id },
              thumb: siteUrl(`/img/works/${item.slug}-480.webp`),
            });
          }
        });
        return entries;
      };
      const images = onlyUnused
        ? library.images.filter((image) => usageEntriesOf(image).length === 0)
        : library.images;
      grid.innerHTML = `${
        unsaved
          ? '<p class="warn">Guarda o descarta los cambios antes de borrar: el servidor debe comprobar todos los usos.</p>'
          : ''
      }${images
        .map((image) => {
          const inGallery = state.works.items.some((item) => item.slug === image.slug);
          const usages = usageEntriesOf(image);
          return `<article class="card">
          <img src="${siteUrl(`/img/works/${image.slug}-480.webp`)}" alt="" loading="lazy" />
          <strong>${image.slug}</strong>
          <span>${image.w}×${image.h} · ${Math.round((image.size ?? 0) / 1024)} KB · ${(image.widths?.length ?? 0) * (image.formats?.length ?? 0)} variantes</span>
          <div class="usage-list">${
            usages.length
              ? usages
                  .map(
                    (entry) =>
                      `<button type="button" class="usage" data-usage-panel="${entry.panel}" data-usage-type="${entry.target.type}" data-usage-id="${entry.target.id}"><img class="usage__thumb" src="${entry.thumb}" alt="" loading="lazy" />${entry.label}</button>`
                  )
                  .join('')
              : '<span class="hint">sin usar</span>'
          }</div>
          ${inGallery ? '' : `<button type="button" data-add="${image.slug}">Añadir a galería</button>`}
          <button type="button" data-replace="${image.slug}">Reemplazar foto</button>
          <button type="button" data-delete="${image.slug}" ${unsaved ? 'disabled' : ''}>Eliminar</button>
        </article>`;
        })
        .join('')}`;

      grid.querySelectorAll('[data-usage-panel]').forEach((button) => {
        button.addEventListener('click', () => {
          const { usagePanel, usageType, usageId } = button.dataset;
          requestFocus(usagePanel, { type: usageType, id: usageId });
          ctx.openPanel(usagePanel);
        });
      });

      grid.querySelectorAll('[data-add]').forEach((button) => {
        button.addEventListener('click', () => {
          const slug = button.dataset.add;
          const dialog = document.createElement('dialog');
          dialog.className = 'library-add-dialog';
          const options = state.works.categories
            .map(
              (category) =>
                `<option value="${category.id}">${
                  state.i18n.es.work.categories?.[category.id] ?? category.id
                }</option>`
            )
            .join('');
          dialog.innerHTML = `<h3>Añadir ${slug} a la galería</h3>
            <label class="field"><span>Categoría</span><select id="library-cat">${options}<option value="__new__">+ Nueva categoría…</option></select></label>
            <label class="field" id="new-cat-field" hidden><span>Nombre de la nueva categoría</span><input id="new-cat-name" type="text" placeholder="Ej. Moda" autocomplete="off" /></label>
            <label class="field"><span>Texto alternativo en español</span><input id="library-alt" type="text" value="${slug.replace(/"/g, '&quot;')}" /></label>
            <menu><button value="cancel">Cancelar</button><button id="library-add-go" type="button" class="primary">Añadir a galería</button></menu>`;
          root.append(dialog);
          const select = dialog.querySelector('#library-cat');
          const newField = dialog.querySelector('#new-cat-field');
          select.addEventListener('change', () => {
            newField.hidden = select.value !== '__new__';
          });
          dialog.querySelector('button[value=cancel]').addEventListener('click', () => dialog.close());
          dialog.addEventListener('close', () => dialog.remove());
          dialog.querySelector('#library-add-go').addEventListener('click', () => {
            let cat = select.value;
            if (cat === '__new__') {
              const label = dialog.querySelector('#new-cat-name').value.trim();
              if (!label) return ctx.toast('Escribe el nombre de la categoría.');
              cat = slugifyClient(label);
              if (!cat) return ctx.toast('Ese nombre no genera un id válido.');
              if (state.works.categories.some((item) => item.id === cat)) {
                return ctx.toast(`Ya existe la categoría ${cat}.`);
              }
              ctx.store.updateMany(['works', 'i18n'], (next) =>
                addCategory(next, { id: cat, label })
              );
            }
            if (!cat || !state.works.categories.some((item) => item.id === cat)) {
              return ctx.toast('Categoría no válida.');
            }
            const alt = dialog.querySelector('#library-alt').value.trim() || slug;
            ctx.store.updateMany(['works', 'i18n'], (next) => {
              addGalleryItem(next, { slug, cat, altEs: alt });
            });
            dialog.close();
            ctx.toast('Añadida a la galería. Guarda para publicarla.');
            renderLibrary();
          });
          dialog.showModal();
        });
      });

      grid.querySelectorAll('[data-delete]').forEach((button) => {
        button.addEventListener('click', async () => {
          if (!confirm(`¿Mover ${button.dataset.delete} a la papelera?`)) return;
          try {
            await ctx.api.deleteLibrary(button.dataset.delete);
            ctx.unregisterImage(button.dataset.delete);
            ctx.toast('Imagen movida a la papelera.');
            ctx.refreshPreview({ section: 'trabajo' });
            ctx.refreshGithubStatus();
            await renderLibrary();
          } catch (error) {
            ctx.toast(error.message);
          }
        });
      });
    }

    const replaceInput = root.querySelector('#replace-file');
    let replacingSlug = '';

    grid.addEventListener('click', (event) => {
      const button = event.target.closest('[data-replace]');
      if (!button) return;
      replacingSlug = button.dataset.replace;
      replaceInput.click();
    });

    replaceInput.addEventListener('change', async (event) => {
      const file = event.target.files?.[0];
      const oldSlug = replacingSlug;
      replacingSlug = '';
      event.target.value = '';
      if (!file || !oldSlug) return;
      try {
        const { entry } = await ctx.api.uploadImage(file);
        ctx.registerImage(entry);
        const usages = countPhotoUsages(ctx.store.get(), oldSlug);
        const message = `Se reemplazará en ${usages.services.length} servicios y ${usages.cases.length} casos. La foto anterior quedará en la biblioteca como sin usar.`;
        const url = URL.createObjectURL(file);
        const dialog = document.createElement('dialog');
        dialog.innerHTML = `<h3>Reemplazar ${oldSlug}</h3>
          <div class="compare">
            <figure><img src="${siteUrl(`/img/works/${oldSlug}-480.webp`)}" alt="Foto anterior"><figcaption>Antes</figcaption></figure>
            <figure><img src="${url}" alt="Archivo nuevo"><figcaption>Después</figcaption></figure>
          </div>
          <p class="hint">${message}</p>
          <div id="replace-usages"></div>
          <menu><button value="cancel">Cancelar</button><button id="apply-replace" type="button" class="primary">Reemplazar</button></menu>`;
        root.append(dialog);
        const usageBox = dialog.querySelector('#replace-usages');
        const labels = [
          ...usages.services.map(
            (id) => `Servicio · ${ctx.store.get().i18n.es.services.items[id]?.title ?? id}`
          ),
          ...usages.cases.map(
            (id) => `Caso · ${ctx.store.get().i18n.es.best.items[id]?.title ?? id}`
          ),
        ];
        labels.forEach((label) => {
          const item = document.createElement('p');
          item.className = 'hint';
          item.textContent = label;
          usageBox.append(item);
        });
        dialog.addEventListener('close', () => {
          URL.revokeObjectURL(url);
          dialog.remove();
        });
        dialog.querySelector('#apply-replace').addEventListener('click', () => {
          dialog.close();
          ctx.store.updateMany(['works', 'services', 'bestWorks', 'i18n'], (next) =>
            replacePhotoReferences(next, oldSlug, entry.slug)
          );
          renderLibrary();
          ctx.refreshPreview({ section: 'trabajo' });
          ctx.toast(`Foto ${oldSlug} reemplazada por ${entry.slug}. Guarda los cambios.`, {
            actionLabel: 'Deshacer',
            timeout: 5000,
            onAction: () => ctx.undoLast(),
          });
        });
        dialog.showModal();
      } catch (error) {
        ctx.toast(error.message);
      }
    });

    await renderLibrary();
  },
};
