import libraryData from '../../content/library.json' with { type: 'json' };
import { site } from '../data/site.js';
import { works, getWorkImage } from '../data/works.js';
import { t } from '../i18n/index.js';
import { prefersReducedMotion } from './scroll.js';
import {
  floatConfig,
  selectFloatPhotos,
  duplicateForLoop,
} from '../data/float-carousel.js';

/**
 * Carrusel flotante infinito bajo la galería de Trabajo.
 * La baraja se elige una vez al cargar; el track se duplica para un bucle
 * continuo y el movimiento lo hace CSS (marquee hacia la derecha).
 */
export function initFloatCarousel({ lightbox } = {}) {
  const rail = document.getElementById('float-rail');
  const track = document.getElementById('float-rail-track');
  if (!rail || !track) return;

  const config = floatConfig(site);
  if (!config.enabled) return;

  const photos = selectFloatPhotos({ library: libraryData, works, config });
  if (!photos.length) return;

  const items = photos.map((photo) => ({
    slug: photo.slug,
    w: photo.w,
    h: photo.h,
    alt: t(`worksAlts.${photo.slug}`) || photo.slug,
  }));

  rail.hidden = false;
  rail.style.setProperty('--float-speed', `${config.speed}s`);
  rail.style.setProperty('--float-size', `${config.size}px`);

  const fragment = document.createDocumentFragment();
  duplicateForLoop(items).forEach((item, index) => {
    const card = document.createElement('div');
    card.className = 'float-card';
    // Un ciclo completo de vaivén repartido entre todas las fotos: así se ve
    // una onda continua a lo largo de la franja, y la copia duplicada coincide.
    card.style.setProperty(
      '--bob-delay',
      `${(-(index % items.length) * 4) / items.length}s`
    );

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'float-card__btn';
    button.dataset.index = String(index);
    button.setAttribute('aria-label', item.alt);

    const picture = document.createElement('picture');
    const source = document.createElement('source');
    source.srcset = getWorkImage(item.slug, 480, 'avif');
    source.type = 'image/avif';

    const img = document.createElement('img');
    img.src = getWorkImage(item.slug, 480, 'webp');
    img.alt = item.alt;
    img.loading = 'lazy';
    img.decoding = 'async';

    picture.append(source, img);
    button.append(picture);
    card.append(button);
    fragment.append(card);
  });
  track.replaceChildren(fragment);

  track.addEventListener('click', (event) => {
    const button = event.target.closest('[data-index]');
    if (!button) return;
    const index = Number(button.dataset.index) % items.length;
    lightbox?.open({ items, index });
  });

  if (prefersReducedMotion) {
    track.style.animation = 'none';
    rail.querySelectorAll('.float-card').forEach((card) => {
      card.style.animation = 'none';
    });
  }
}
