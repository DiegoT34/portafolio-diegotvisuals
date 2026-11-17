import { services } from '../data/services.js';
import { bindAll, bindAttr, bindText, t } from '../i18n/index.js';
import { prefersReducedMotion } from './scroll.js';

export function initServices() {
  const list = document.getElementById('services-list');
  const preview = document.getElementById('services-preview');
  const previewInner = document.getElementById('services-preview-inner');
  const previewLabel = document.getElementById('services-preview-label');

  if (!list) return;

  list.innerHTML = services
    .map((service, index) => {
      const title = t(`services.items.${service.id}.title`);
      const description = t(`services.items.${service.id}.description`);
      const tags = Array.from({ length: service.tagCount }, (_, tagIndex) => {
        const key = `services.items.${service.id}.tags.${tagIndex}`;
        return `<span class="service__tag" data-i18n="${key}">${t(key)}</span>`;
      }).join('');

      return `
        <article class="service" tabindex="0" data-index="${index}" data-service-id="${service.id}">
          <span class="service__number">${service.number}</span>
          <div class="service__main">
            <h3 class="service__title" data-i18n="services.items.${service.id}.title">${title}</h3>
            <div class="service__tags">${tags}</div>
          </div>
          <p class="service__desc" data-i18n="services.items.${service.id}.description">${description}</p>
        </article>
      `;
    })
    .join('');

  bindAll(list);

  if (!preview || !previewInner) return;

  const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!canHover) {
    preview.remove();
    return;
  }

  // Un elemento por cada medio de cada servicio
  const mediaNodes = services.map((service) =>
    service.media.map((item, mediaIndex) => {
      let node;

      if (item.type === 'video') {
        node = document.createElement('video');
        node.muted = true;
        node.loop = true;
        node.playsInline = true;
        node.preload = 'none';
        node.poster = item.poster;
        node.src = item.src;
        node.setAttribute('muted', '');
        node.setAttribute('playsinline', '');
        node.setAttribute('disablepictureinpicture', '');
        bindAttr(
          node,
          'aria-label',
          `services.items.${service.id}.media.${mediaIndex}`
        );
      } else {
        node = document.createElement('img');
        node.loading = 'lazy';
        node.decoding = 'async';
        bindAttr(node, 'alt', `services.items.${service.id}.media.${mediaIndex}`);
        node.addEventListener(
          'error',
          () => {
            if (item.fallback && node.src !== item.fallback) node.src = item.fallback;
          },
          { once: true }
        );
        node.src = item.src;
      }

      node.classList.add('services-preview__media-item');
      previewInner.append(node);
      return node;
    })
  );

  const rows = [...list.querySelectorAll('.service')];
  const nodesFlat = mediaNodes.flat();

  let timer = null;
  let activeService = -1;
  let activeMedia = 0;

  const clearTimer = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };

  const pauseVideos = () => {
    nodesFlat.forEach((node) => {
      if (node.tagName === 'VIDEO') node.pause();
    });
  };

  const setMedia = (serviceIndex, mediaIndex) => {
    activeMedia = mediaIndex;

    mediaNodes[serviceIndex].forEach((node, index) => {
      const isActive = index === mediaIndex;
      node.classList.toggle('is-active', isActive);

      if (node.tagName === 'VIDEO') {
        if (isActive) {
          try {
            node.currentTime = 0;
          } catch {
            /* el video aún no tiene metadatos */
          }
          const play = node.play();
          if (play) play.catch(() => {});
        } else {
          node.pause();
        }
      }
    });
  };

  const randomIndex = (count, current) => {
    if (count < 2) return 0;
    let next = current;
    while (next === current) {
      next = Math.floor(Math.random() * count);
    }
    return next;
  };

  const scheduleRotation = (serviceIndex, rotate) => {
    const [min, max] = rotate.range ?? [rotate.interval, rotate.interval];
    const delay = min + Math.random() * (max - min);

    timer = setTimeout(() => {
      if (activeService !== serviceIndex) return;
      const count = mediaNodes[serviceIndex].length;
      setMedia(serviceIndex, randomIndex(count, activeMedia));
      scheduleRotation(serviceIndex, rotate);
    }, delay);
  };

  const positionPreview = (serviceIndex) => {
    const row = rows[serviceIndex];
    if (!row) return;

    const listRect = list.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    const topWithinList = rowRect.top - listRect.top;
    const centered =
      topWithinList + rowRect.height / 2 - preview.offsetHeight / 2;
    // No dejar que la vista previa estire la sección: se mantiene dentro
    // de la altura de la lista para que el resto de la página no salte.
    const maxOffset = Math.max(0, listRect.height - preview.offsetHeight);

    preview.style.marginTop = `${Math.max(
      0,
      Math.min(centered, maxOffset)
    ).toFixed(1)}px`;
  };

  const show = (serviceIndex) => {
    if (activeService === serviceIndex) {
      positionPreview(serviceIndex);
      preview.classList.add('is-visible');
      return;
    }

    clearTimer();
    pauseVideos();
    nodesFlat.forEach((node) => node.classList.remove('is-active'));
    activeService = serviceIndex;

    const media = mediaNodes[serviceIndex];
    const first = media.length > 1 ? Math.floor(Math.random() * media.length) : 0;
    setMedia(serviceIndex, first);

    if (previewLabel) {
      bindText(
        previewLabel,
        `services.items.${services[serviceIndex].id}.short`
      );
    }

    positionPreview(serviceIndex);
    preview.classList.add('is-visible');

    const { rotate } = services[serviceIndex];
    if (rotate && media.length > 1 && !prefersReducedMotion) {
      scheduleRotation(serviceIndex, rotate);
    }
  };

  const hide = () => {
    clearTimer();
    pauseVideos();
    preview.classList.remove('is-visible');
    activeService = -1;
  };

  rows.forEach((row, index) => {
    row.addEventListener('pointerenter', () => show(index));
    row.addEventListener('focus', () => show(index));
  });

  list.addEventListener('pointerleave', hide);

  list.addEventListener('focusout', (event) => {
    if (!list.contains(event.relatedTarget)) hide();
  });

  window.addEventListener('resize', () => {
    if (activeService >= 0) positionPreview(activeService);
  });
}
