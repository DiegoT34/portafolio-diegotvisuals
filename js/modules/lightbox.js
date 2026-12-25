import { stopScroll, startScroll } from './scroll.js';
import { onLanguageChange, t } from '../i18n/index.js';
import { asset } from '../asset.js';

const imagePath = (slug, width, format = 'webp') =>
  asset(`/img/works/${slug}-${width}.${format}`);

const wrap = (value, length) => ((value % length) + length) % length;

export function createLightbox() {
  const dialog = document.getElementById('lightbox');
  const stage = document.getElementById('lightbox-stage');
  const counter = document.getElementById('lightbox-count');
  const closeButton = dialog?.querySelector('.lightbox__close');
  const prevButton = dialog?.querySelector('.lightbox__nav--prev');
  const nextButton = dialog?.querySelector('.lightbox__nav--next');

  if (!dialog || !stage) return { open: () => {} };

  const slides = [...stage.querySelectorAll('.lightbox__slide')].map((el) => ({
    el,
    img: el.querySelector('img'),
    pos: Number(el.dataset.pos),
  }));

  let items = [];
  let index = 0;

  const setImage = (slide, item) => {
    if (!item) return;

    slide.img.onerror = () => {
      slide.img.onerror = null;
      slide.img.src = imagePath(item.slug, 1600);
    };

    slide.img.src = imagePath(item.slug, 1600, 'avif');
    slide.img.alt = t(`worksAlts.${item.slug}`);
  };

  const preload = (offset) => {
    if (!items.length) return;
    const item = items[wrap(index + offset, items.length)];
    if (!item) return;
    const img = new Image();
    img.src = imagePath(item.slug, 1600, 'avif');
  };

  const updateCounter = () => {
    if (!counter) return;
    counter.textContent = `${String(index + 1).padStart(2, '0')} / ${String(
      items.length
    ).padStart(2, '0')}`;
  };

  const paint = () => {
    slides.forEach((slide) => {
      slide.el.dataset.pos = String(slide.pos);
    });
  };

  const renderAll = () => {
    slides.forEach((slide, i) => {
      slide.pos = i - 2;
      setImage(slide, items[wrap(index + slide.pos, items.length)]);
    });
    paint();
    updateCounter();
    preload(-2);
    preload(-1);
    preload(1);
    preload(2);
  };

  const next = () => {
    if (items.length < 2) return;
    index = wrap(index + 1, items.length);

    slides.forEach((slide) => {
      let nextPos = slide.pos - 1;

      if (nextPos < -2) {
        nextPos = 2;
        slide.pos = nextPos;
        setImage(slide, items[wrap(index + nextPos, items.length)]);
      } else {
        slide.pos = nextPos;
      }
    });

    paint();
    updateCounter();
    preload(2);
    preload(1);
  };

  const previous = () => {
    if (items.length < 2) return;
    index = wrap(index - 1, items.length);

    slides.forEach((slide) => {
      let nextPos = slide.pos + 1;

      if (nextPos > 2) {
        nextPos = -2;
        slide.pos = nextPos;
        setImage(slide, items[wrap(index + nextPos, items.length)]);
      } else {
        slide.pos = nextPos;
      }
    });

    paint();
    updateCounter();
    preload(-2);
    preload(-1);
  };

  const close = () => {
    dialog.close();
    startScroll();
  };

  const open = ({ items: list, index: start }) => {
    items = list.filter(Boolean);
    if (!items.length) return;
    index = wrap(start ?? 0, items.length);

    renderAll();

    if (!dialog.open) dialog.showModal();
    stopScroll();

    // El foco vuelve al cierre, sin robar el scroll
    closeButton?.focus({ preventScroll: true });
  };

  closeButton?.addEventListener('click', close);
  prevButton?.addEventListener('click', previous);
  nextButton?.addEventListener('click', next);

  slides.forEach((slide) => {
    slide.el.addEventListener('click', () => {
      if (slide.pos === -1) previous();
      if (slide.pos === 1) next();
    });
  });

  stage.addEventListener('click', (event) => {
    if (event.target === stage) close();
  });

  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) close();
  });

  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      next();
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      previous();
    }
  });

  // Gestos táctiles
  let touchStartX = 0;

  dialog.addEventListener(
    'touchstart',
    (event) => {
      touchStartX = event.changedTouches[0].clientX;
    },
    { passive: true }
  );

  dialog.addEventListener(
    'touchend',
    (event) => {
      const delta = event.changedTouches[0].clientX - touchStartX;
      if (Math.abs(delta) < 60) return;
      delta < 0 ? next() : previous();
    },
    { passive: true }
  );

  const paintAlts = () => {
    slides.forEach((slide) => {
      const item = items[wrap(index + slide.pos, items.length)];
      if (item) slide.img.alt = t(`worksAlts.${item.slug}`);
    });
  };

  onLanguageChange(() => {
    if (dialog.open) paintAlts();
  });

  return { open };
}
