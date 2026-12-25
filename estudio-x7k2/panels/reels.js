import { siteUrl } from '../site-url.js';
import {
  addReel,
  removeReel,
  moveReel,
  replaceReel,
  slugifyClient,
  uniqueSlugClient,
} from '../ops.js';
import { languageTabs, textField } from '../fields.js';

export default {
  label: 'Reels',
  keys: ['reels', 'services', 'i18n'],
  mount(root, ctx) {
    const state = () => ctx.store.get();

    root.innerHTML = `
      <h2>Reels</h2>
      <div class="toolbar">
        <label class="upload">Subir reel<input type="file" accept="video/mp4,video/quicktime,video/webm" hidden></label>
      </div>
      <p class="hint">Se comprimen a MP4 vertical (altura máxima 960, sin audio) y se les genera el póster. Los archivos viejos se limpian desde Ajustes.</p>
      <div class="grid" id="reels"></div>
    `;

    const grid = root.querySelector('#reels');

    function render() {
      grid.innerHTML = state()
        .reels.map(
          (reel, index) => `
        <article class="card" data-id="${reel.id}">
          <video src="${siteUrl(reel.src)}?v=${reel.version}" poster="${siteUrl(reel.poster)}?v=${reel.version}" muted loop playsinline controls preload="metadata"></video>
          <strong>${state().i18n.es.reels.items[reel.id]?.title ?? reel.id}</strong>
          <span>${state().i18n.es.reels.items[reel.id]?.category ?? ''}</span>
          <div class="card__actions">
            <button type="button" data-up ${index === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" data-down ${index === state().reels.length - 1 ? 'disabled' : ''}>↓</button>
            <label class="upload">Reemplazar<input type="file" accept="video/mp4,video/quicktime,video/webm" data-replace hidden></label>
            <button type="button" data-edit>Textos</button>
            <button type="button" data-remove>Eliminar</button>
          </div>
        </article>
      `
        )
        .join('');
      bind();
    }

    async function uploadNew(input) {
      const file = input.files?.[0];
      if (!file) return;
      const title = prompt('Título en español:', file.name.replace(/\.[^.]+$/, '')) || 'Reel';
      const category = prompt('Categoría en español:', 'General') || 'General';
      input.disabled = true;
      ctx.toast('Subiendo y comprimiendo…');
      try {
        const { reel } = await ctx.api.uploadVideo(file);
        const id = uniqueSlugClient(
          slugifyClient(title) || 'reel',
          new Set(state().reels.map((item) => item.id))
        );
        ctx.store.updateMany(['reels', 'i18n'], (next) =>
          addReel(next, { id, ...reel, title, category })
        );
        render();
        ctx.toast('Reel añadido. Guarda para publicarlo.');
        ctx.refreshPreview({ section: 'reels' });
        ctx.refreshGithubStatus();
      } catch (error) {
        ctx.toast(error.message);
      } finally {
        input.disabled = false;
        input.value = '';
      }
    }

    async function replaceFile(id, input) {
      const file = input.files?.[0];
      if (!file) return;
      input.disabled = true;
      ctx.toast('Subiendo y comprimiendo…');
      try {
        const { reel } = await ctx.api.uploadVideo(file);
        ctx.store.updateMany(['reels', 'services'], (next) => replaceReel(next, id, reel));
        render();
        ctx.toast('Reel reemplazado. Guarda para publicarlo.');
        ctx.refreshPreview({ section: 'reels' });
        ctx.refreshGithubStatus();
      } catch (error) {
        ctx.toast(error.message);
      } finally {
        input.disabled = false;
        input.value = '';
      }
    }

    function openTexts(id) {
      let lang = 'es';
      const dialog = document.createElement('dialog');
      dialog.innerHTML = `<form method="dialog"><h3>Textos de ${id}</h3><div id="tabs"></div><div id="fields"></div><menu><button value="cancel">Cerrar</button></menu></form>`;
      root.append(dialog);
      const tabs = dialog.querySelector('#tabs');
      const fields = dialog.querySelector('#fields');
      const draw = () => {
        tabs.innerHTML = '';
        tabs.append(
          languageTabs(lang, (next) => {
            lang = next;
            draw();
          })
        );
        fields.innerHTML = '';
        const item = state().i18n[lang].reels.items[id] ?? { title: '', category: '' };
        const esItem = state().i18n.es.reels.items[id] ?? { title: '', category: '' };
        fields.append(
          textField({
            label: `Título (${lang.toUpperCase()})`,
            value: item.title,
            path: `reels.items.${id}.title`,
            onLive: ctx.previewText,
            reference: lang === 'es' ? '' : esItem.title ?? '',
            onCopy: lang === 'es' ? null : () => esItem.title ?? '',
            onChange: (value) =>
              ctx.store.update('i18n', (i18n) => {
                i18n[lang].reels.items[id].title = value;
              }),
          }),
          textField({
            label: `Categoría (${lang.toUpperCase()})`,
            value: item.category,
            path: `reels.items.${id}.category`,
            onLive: ctx.previewText,
            reference: lang === 'es' ? '' : esItem.category ?? '',
            onCopy: lang === 'es' ? null : () => esItem.category ?? '',
            onChange: (value) =>
              ctx.store.update('i18n', (i18n) => {
                i18n[lang].reels.items[id].category = value;
              }),
          })
        );
      };
      draw();
      dialog.addEventListener('close', () => {
        dialog.remove();
        render();
      });
      dialog.showModal();
    }

    function bind() {
      grid.querySelectorAll('.card').forEach((card) => {
        const id = card.dataset.id;
        const index = state().reels.findIndex((reel) => reel.id === id);
        card.querySelector('[data-up]').addEventListener('click', () => {
          ctx.store.updateMany(['reels'], (next) => moveReel(next, index, index - 1));
          render();
        });
        card.querySelector('[data-down]').addEventListener('click', () => {
          ctx.store.updateMany(['reels'], (next) => moveReel(next, index, index + 1));
          render();
        });
        card.querySelector('[data-edit]').addEventListener('click', () => openTexts(id));
        card.querySelector('[data-remove]').addEventListener('click', () => {
          if (!confirm(`¿Eliminar el reel ${id}?`)) return;
          try {
            ctx.store.updateMany(['reels', 'i18n'], (next) => removeReel(next, id));
            render();
            ctx.toast('Reel eliminado. Guarda para publicarlo.');
            ctx.refreshPreview({ section: 'reels' });
            ctx.refreshGithubStatus();
          } catch (error) {
            ctx.toast(error.message);
          }
        });
        card.querySelector('[data-replace]').addEventListener('change', (event) => {
          replaceFile(id, event.target);
        });
      });
    }

    root.querySelector('input[type=file]').addEventListener('change', (event) => {
      uploadNew(event.target);
    });

    render();
  },
};
