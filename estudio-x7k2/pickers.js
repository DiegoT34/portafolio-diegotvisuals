import { siteUrl } from './site-url.js';

function imageLabel(ctx, image) {
  return ctx.store.get().i18n.es.worksAlts?.[image.slug] ?? image.slug;
}

function reelLabel(ctx, reel) {
  return ctx.store.get().i18n.es.reels.items?.[reel.id]?.title ?? reel.id;
}

export function openPicker({
  ctx,
  mode = 'images',
  multiple = false,
  title = 'Elegir imagen',
  excludeSlugs = new Set(),
  onSelect,
}) {
  let tab = mode === 'media' ? 'images' : mode;
  const selected = new Map();
  const dialog = document.createElement('dialog');
  dialog.className = 'picker-dialog';
  dialog.innerHTML = `
    <header class="picker-head">
      <div>
        <h3>${title}</h3>
        <p class="hint">Haz clic en una foto${multiple ? ' o varias' : ''} y confirma.</p>
      </div>
      <button type="button" class="picker-close" aria-label="Cerrar">×</button>
    </header>
    ${
      mode === 'media'
        ? `<div class="picker-tabs" role="tablist">
            <button type="button" role="tab" data-tab="images" class="is-active">Fotos</button>
            <button type="button" role="tab" data-tab="reels">Reels</button>
          </div>`
        : ''
    }
    <div class="picker-search">
      <input type="search" placeholder="Buscar por nombre o descripción…" aria-label="Buscar en la biblioteca" />
    </div>
    <div class="picker-grid"></div>
    <footer class="picker-foot">
      <span class="hint picker-count"></span>
      <div>
        <button type="button" class="picker-cancel">Cancelar</button>
        <button type="button" class="primary picker-use" disabled>Usar</button>
      </div>
    </footer>
  `;
  document.body.append(dialog);

  const grid = dialog.querySelector('.picker-grid');
  const search = dialog.querySelector('.picker-search input');
  const count = dialog.querySelector('.picker-count');
  const use = dialog.querySelector('.picker-use');

  const updateCount = () => {
    count.textContent = selected.size
      ? `${selected.size} seleccionada${selected.size === 1 ? '' : 's'}`
      : multiple
        ? 'Puedes elegir varias'
        : 'Elige una';
    use.disabled = selected.size === 0;
    use.textContent = multiple && selected.size ? `Usar ${selected.size}` : 'Usar';
  };

  const toggle = (key, value) => {
    if (multiple) {
      if (selected.has(key)) selected.delete(key);
      else selected.set(key, value);
    } else {
      selected.clear();
      selected.set(key, value);
    }
    grid.querySelectorAll('.picker-card').forEach((card) => {
      const isSelected = selected.has(card.dataset.key);
      card.classList.toggle('is-selected', isSelected);
      card.setAttribute('aria-pressed', String(isSelected));
    });
    updateCount();
  };

  const makeImageCard = (image) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'picker-card';
    card.dataset.key = image.slug;
    card.setAttribute('aria-pressed', 'false');
    const img = document.createElement('img');
    img.src = siteUrl(`/img/works/${image.slug}-480.webp`);
    img.alt = '';
    img.loading = 'lazy';
    const title = document.createElement('span');
    title.className = 'picker-card__title';
    title.textContent = imageLabel(ctx, image);
    const meta = document.createElement('small');
    meta.textContent = `${image.slug} · ${image.w}×${image.h}`;
    const check = document.createElement('i');
    check.className = 'picker-check';
    check.textContent = '✓';
    card.append(img, title, meta, check);
    card.addEventListener('click', () =>
      toggle(image.slug, {
        type: 'image',
        slug: image.slug,
        alt: imageLabel(ctx, image),
        w: image.w,
        h: image.h,
      })
    );
    return card;
  };

  const makeReelCard = (reel) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'picker-card picker-card--reel';
    card.dataset.key = `reel:${reel.id}`;
    card.setAttribute('aria-pressed', 'false');
    const img = document.createElement('img');
    img.src = `${reel.poster}?v=${reel.version}`;
    img.alt = '';
    img.loading = 'lazy';
    const title = document.createElement('span');
    title.className = 'picker-card__title';
    title.textContent = reelLabel(ctx, reel);
    const meta = document.createElement('small');
    meta.textContent = `Reel · ${reel.id}`;
    const check = document.createElement('i');
    check.className = 'picker-check';
    check.textContent = '✓';
    card.append(img, title, meta, check);
    card.addEventListener('click', () =>
      toggle(`reel:${reel.id}`, {
        type: 'video',
        id: reel.id,
        src: reel.src,
        poster: reel.poster,
        version: reel.version,
        title: reelLabel(ctx, reel),
      })
    );
    return card;
  };

  const draw = () => {
    grid.innerHTML = '';
    if (tab === 'reels') {
      ctx.store.get().reels.forEach((reel) => grid.append(makeReelCard(reel)));
    } else {
      ctx.library.images
        .filter((image) => !excludeSlugs.has(image.slug))
        .forEach((image) => grid.append(makeImageCard(image)));
    }
    search.value = '';
    grid.querySelectorAll('.picker-card').forEach((card) => {
      const isSelected = selected.has(card.dataset.key);
      card.classList.toggle('is-selected', isSelected);
      card.setAttribute('aria-pressed', String(isSelected));
    });
    updateCount();
  };

  dialog.querySelectorAll('[data-tab]').forEach((button) => {
    button.addEventListener('click', () => {
      tab = button.dataset.tab;
      dialog.querySelectorAll('[data-tab]').forEach((tabButton) => {
        tabButton.classList.toggle('is-active', tabButton === button);
      });
      draw();
    });
  });

  search.addEventListener('input', () => {
    const query = search.value.trim().toLowerCase();
    grid.querySelectorAll('.picker-card').forEach((card) => {
      card.hidden = query && !card.textContent.toLowerCase().includes(query);
    });
  });

  const close = () => {
    dialog.close();
    dialog.remove();
  };

  dialog.querySelector('.picker-close').addEventListener('click', close);
  dialog.querySelector('.picker-cancel').addEventListener('click', close);
  use.addEventListener('click', () => {
    const values = [...selected.values()];
    close();
    onSelect(values);
  });
  dialog.addEventListener('cancel', close);
  dialog.addEventListener('close', () => dialog.remove());
  draw();
  dialog.showModal();
}
