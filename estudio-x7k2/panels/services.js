import { siteUrl } from '../site-url.js';
import {
  addService,
  addServiceMedia,
  removeService,
  removeServiceMedia,
  moveServiceMedia,
  setServiceRotation,
  duplicateService,
  slugifyClient,
  uniqueSlugClient,
} from '../ops.js';
import { consumeFocus, highlight } from '../focus.js';
import { languageTabs, textField, chipsField, copySectionFromEs } from '../fields.js';
import { openPicker } from '../pickers.js';

export default {
  label: 'Servicios',
  keys: ['services', 'i18n'],
  mount(root, ctx) {
    let lang = ctx.ui.lang('servicios', 'es');
    const state = () => ctx.store.get();

    root.innerHTML = `
      <h2>Servicios</h2>
      <div id="lang"></div>
      <div class="toolbar"><button id="add-service" type="button">Añadir servicio</button></div>
      <div id="services"></div>
    `;
    const langBox = root.querySelector('#lang');
    const list = root.querySelector('#services');

    function render() {
      langBox.innerHTML = '';
      langBox.append(
        languageTabs(lang, (next) => {
          lang = next;
          ctx.ui.setLang('servicios', next);
          render();
        })
      );
      if (lang !== 'es') {
        const copyAll = document.createElement('button');
        copyAll.type = 'button';
        copyAll.textContent = 'Copiar todo desde ES';
        copyAll.addEventListener('click', () => {
          copySectionFromEs(ctx, state().i18n, lang, ['services']);
          render();
        });
        langBox.append(copyAll);
      }
      list.innerHTML = '';
      state().services.forEach((service, index) => {
        const item = state().i18n[lang].services.items[service.id] ?? {};
        const esItem = state().i18n.es.services.items[service.id] ?? {};
        const details = document.createElement('details');
        details.className = 'service-editor';
        details.dataset.id = service.id;
        details.open = index === 0;
        const summary = document.createElement('summary');
        summary.textContent = `${String(index + 1).padStart(2, '0')} · ${item.title ?? service.id}`;
        const body = document.createElement('div');
        body.className = 'service-body';

        body.append(
          textField({
            label: `Título (${lang.toUpperCase()})`,
            value: item.title ?? '',
            path: `services.items.${service.id}.title`,
            onLive: ctx.previewText,
            reference: lang === 'es' ? '' : esItem.title ?? '',
            onCopy: lang === 'es' ? null : () => esItem.title ?? '',
            onChange: (value) =>
              ctx.store.update('i18n', (i18n) => {
                i18n[lang].services.items[service.id].title = value;
              }),
          }),
          textField({
            label: 'Etiqueta corta',
            value: item.short ?? '',
            reference: lang === 'es' ? '' : esItem.short ?? '',
            onCopy: lang === 'es' ? null : () => esItem.short ?? '',
            onChange: (value) =>
              ctx.store.update('i18n', (i18n) => {
                i18n[lang].services.items[service.id].short = value;
              }),
          }),
          textField({
            label: 'Descripción',
            value: item.description ?? '',
            multiline: true,
            path: `services.items.${service.id}.description`,
            onLive: ctx.previewText,
            reference: lang === 'es' ? '' : esItem.description ?? '',
            onCopy: lang === 'es' ? null : () => esItem.description ?? '',
            onChange: (value) =>
              ctx.store.update('i18n', (i18n) => {
                i18n[lang].services.items[service.id].description = value;
              }),
          }),
          chipsField({
            label: 'Tags',
            values: item.tags ?? [],
            path: `services.items.${service.id}.tags`,
            onLive: (path, values) =>
              values.forEach((value, index) => ctx.previewText(`${path}.${index}`, value)),
            reference: lang === 'es' ? null : esItem.tags ?? [],
            onCopy: lang === 'es' ? null : () => esItem.tags ?? [],
            onChange: (values) =>
              ctx.store.update('i18n', (i18n) => {
                i18n[lang].services.items[service.id].tags = values;
              }),
          })
        );

        const mediaTitle = document.createElement('h4');
        mediaTitle.textContent = 'Medios';
        body.append(mediaTitle);
        const mediaList = document.createElement('div');
        service.media.forEach((media, mediaIndex) => {
          const row = document.createElement('div');
          row.className = 'media-row';
          if (media.type === 'image') {
            const img = document.createElement('img');
            img.src = siteUrl(`/img/works/${media.slug}-480.webp`);
            img.alt = '';
            img.loading = 'lazy';
            row.append(img);
          } else {
            const video = document.createElement('video');
            video.src = `${media.src}?v=${media.version ?? 1}`;
            video.poster = `${media.poster}?v=${media.version ?? 1}`;
            video.muted = true;
            video.playsInline = true;
            video.preload = 'metadata';
            row.append(video);
          }
          row.append(
            textField({
              label: `Descripción del medio (${lang.toUpperCase()})`,
              value: item.media?.[mediaIndex] ?? '',
              reference: lang === 'es' ? '' : esItem.media?.[mediaIndex] ?? '',
              onCopy: lang === 'es' ? null : () => esItem.media?.[mediaIndex] ?? '',
              onChange: (value) =>
                ctx.store.update('i18n', (i18n) => {
                  i18n[lang].services.items[service.id].media[mediaIndex] = value;
                }),
            })
          );
          const actions = document.createElement('div');
          actions.className = 'card__actions';
          const up = document.createElement('button');
          up.type = 'button';
          up.textContent = '↑';
          up.disabled = mediaIndex === 0;
          up.addEventListener('click', () => {
            ctx.store.updateMany(['services', 'i18n'], (next) =>
              moveServiceMedia(next, service.id, mediaIndex, mediaIndex - 1)
            );
            render();
          });
          const down = document.createElement('button');
          down.type = 'button';
          down.textContent = '↓';
          down.disabled = mediaIndex === service.media.length - 1;
          down.addEventListener('click', () => {
            ctx.store.updateMany(['services', 'i18n'], (next) =>
              moveServiceMedia(next, service.id, mediaIndex, mediaIndex + 1)
            );
            render();
          });
          const remove = document.createElement('button');
          remove.type = 'button';
          remove.textContent = 'Quitar';
          remove.addEventListener('click', () => {
            ctx.store.updateMany(['services', 'i18n'], (next) =>
              removeServiceMedia(next, service.id, mediaIndex)
            );
            render();
          });
          actions.append(up, down, remove);
          row.append(actions);
          mediaList.append(row);
        });
        body.append(mediaList);

        const addMedia = document.createElement('button');
        addMedia.type = 'button';
        addMedia.className = 'button';
        addMedia.textContent = 'Añadir medio desde biblioteca';
        addMedia.addEventListener('click', () => {
          openPicker({
            ctx,
            mode: 'media',
            multiple: true,
            title: `Añadir medios a ${item.title ?? service.id}`,
            onSelect: (mediaItems) => {
              if (!mediaItems.length) return;
              ctx.store.updateMany(['services', 'i18n'], (next) => {
                mediaItems.forEach((choice) => {
                  if (choice.type === 'video') {
                    addServiceMedia(next, service.id, {
                      type: 'video',
                      src: choice.src,
                      poster: choice.poster,
                      version: choice.version,
                    });
                  } else {
                    addServiceMedia(next, service.id, { type: 'image', slug: choice.slug });
                  }
                });
              });
              render();
              ctx.toast(`${mediaItems.length} medio(s) añadido(s).`);
            },
          });
        });
        body.append(addMedia);

        const rotation = document.createElement('div');
        rotation.className = 'field';
        const label = document.createElement('span');
        label.textContent = 'Rotación de la vista previa';
        const select = document.createElement('select');
        const current = service.rotate
          ? service.rotate.interval
            ? 'interval'
            : 'range'
          : 'none';
        select.innerHTML = `<option value="none">Sin rotación</option><option value="interval">Intervalo fijo</option><option value="range">Rango aleatorio</option>`;
        select.value = current;
        select.addEventListener('change', () => {
          let rotate = null;
          if (select.value === 'interval') {
            const value = Number(prompt('Intervalo en milisegundos:', service.rotate?.interval ?? 2000));
            if (!Number.isFinite(value) || value <= 0) return render();
            rotate = { interval: value };
          }
          if (select.value === 'range') {
            const raw = prompt('Rango mínimo-máximo en milisegundos:', '3000-5000');
            const [min, max] = String(raw).split('-').map(Number);
            if (!Number.isFinite(min) || !Number.isFinite(max) || min <= 0 || min >= max) {
              return render();
            }
            rotate = { range: [min, max] };
          }
          ctx.store.updateMany(['services'], (next) => setServiceRotation(next, service.id, rotate));
          render();
        });
        rotation.append(label, select);
        body.append(rotation);

        const duplicate = document.createElement('button');
        duplicate.type = 'button';
        duplicate.className = 'duplicate';
        duplicate.textContent = 'Duplicar';
        duplicate.addEventListener('click', () => {
          const newId = uniqueSlugClient(
            `${service.id}-copia`,
            new Set(state().services.map((item) => item.id))
          );
          ctx.store.updateMany(['services', 'i18n'], (next) =>
            duplicateService(next, service.id, newId)
          );
          render();
          ctx.toast(`Servicio ${newId} creado.`, {
            actionLabel: 'Deshacer',
            timeout: 5000,
            onAction: () => ctx.undoLast(),
          });
        });
        body.append(duplicate);

        const removeButton = document.createElement('button');
        removeButton.type = 'button';
        removeButton.textContent = 'Eliminar servicio';
        removeButton.addEventListener('click', () => {
          ctx.store.updateMany(['services', 'i18n'], (next) => removeService(next, service.id), {
            label: 'Quitar servicio',
          });
          render();
          ctx.toast(`Servicio ${service.id} quitado.`, {
            actionLabel: 'Deshacer',
            timeout: 5000,
            onAction: () => ctx.undoLast(),
          });
        });
        body.append(removeButton);

        details.append(summary, body);
        list.append(details);
      });

      const target = consumeFocus('servicios');
      if (target?.type === 'service') {
        const editor = [...list.querySelectorAll('.service-editor')].find(
          (element) => element.dataset.id === target.id
        );
        if (editor) {
          editor.open = true;
          highlight(editor);
        }
      }
    }

    root.querySelector('#add-service').addEventListener('click', () => {
      const title = prompt('Título del servicio en español:');
      if (!title) return;
      const id = uniqueSlugClient(
        slugifyClient(title) || 'servicio',
        new Set(state().services.map((service) => service.id))
      );
      const short = prompt('Etiqueta corta:', title) || title;
      const description = prompt('Descripción:', title) || title;
      const first = ctx.library.images[0];
      ctx.store.updateMany(['services', 'i18n'], (next) => {
        addService(next, { id, title, short, description, tags: [] });
        if (first) addServiceMedia(next, id, { type: 'image', slug: first.slug });
      });
      render();
    });

    render();
  },
};
