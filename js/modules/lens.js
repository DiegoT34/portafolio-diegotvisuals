import { asset } from '../asset.js';

const ZOOM = 1.9;

/**
 * Lente de vidrio sobre cualquier fotografía de la página: galería,
 * "8 piezas", sobre mí, vista previa de servicios y carrusel.
 * Amplía la imagen bajo el cursor dentro de una burbuja de vidrio.
 */
export function initPhotoLens() {
  const lenses = [...document.querySelectorAll('.photo-lens')].map((el) => ({
    el,
    media: el.querySelector('.photo-lens__media'),
  }));

  if (!lenses.length) return;

  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    lenses.forEach(({ el }) => el.remove());
    return;
  }

  let currentImage = null;
  let frame = null;
  let x = 0;
  let y = 0;

  const findImage = (target) => {
    if (!(target instanceof Element)) return null;

    const card = target.closest('.work-card__btn');
    if (card) return card.querySelector('img');

    const slide = target.closest('.lightbox__slide');
    if (slide) return slide.querySelector('img');

    const caseCard = target.closest('.case');
    if (caseCard) return caseCard.querySelector('.case__media img');

    const about = target.closest('.about__frame');
    if (about) return about.querySelector('img');

    const preview = target.closest('.services-preview');
    if (preview) return preview.querySelector('img.is-active');

    return null;
  };

  const show = () => {
    lenses.forEach(({ el }) => el.classList.add('is-visible'));
    document.documentElement.classList.add('has-lens');
  };

  const hide = () => {
    lenses.forEach(({ el }) => el.classList.remove('is-visible'));
    document.documentElement.classList.remove('has-lens');
    currentImage = null;
  };

  const setBackground = (src) => {
    lenses.forEach(({ media }) => {
      if (media) media.style.backgroundImage = `url("${src}")`;
    });
  };

  const update = () => {
    frame = null;
    if (!currentImage) return;

    const rect = currentImage.getBoundingClientRect();
    const naturalWidth = currentImage.naturalWidth;
    const naturalHeight = currentImage.naturalHeight;
    if (!naturalWidth || !naturalHeight) return;

    const fit = getComputedStyle(currentImage).objectFit;
    let scale = rect.width / naturalWidth;
    let offsetX = 0;
    let offsetY = 0;

    if (fit === 'cover' || fit === 'contain') {
      scale =
        fit === 'cover'
          ? Math.max(rect.width / naturalWidth, rect.height / naturalHeight)
          : Math.min(rect.width / naturalWidth, rect.height / naturalHeight);
      offsetX = (rect.width - naturalWidth * scale) / 2;
      offsetY = (rect.height - naturalHeight * scale) / 2;
    }

    const contentWidth = naturalWidth * scale;
    const contentHeight = naturalHeight * scale;

    lenses.forEach(({ el, media }) => {
      const size = el.offsetWidth;

      el.style.left = `${x}px`;
      el.style.top = `${y}px`;

      if (!media) return;
      media.style.backgroundSize = `${contentWidth * ZOOM}px ${contentHeight * ZOOM}px`;
      media.style.backgroundPosition = `${
        size / 2 - (x - rect.left - offsetX) * ZOOM
      }px ${size / 2 - (y - rect.top - offsetY) * ZOOM}px`;
    });
  };

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };

  window.addEventListener(
    'pointermove',
    (event) => {
      x = event.clientX;
      y = event.clientY;

      const image = findImage(event.target);

      if (!image) {
        if (currentImage) hide();
        return;
      }

      if (image !== currentImage) {
        currentImage = image;
        setBackground(image.currentSrc);

        // En la galería, sube la resolución de la lente cuando está lista.
        const button = event.target.closest?.('.work-card__btn');
        const slug = button?.dataset.slug;
        if (slug) {
          const hiRes = new Image();
          hiRes.src = asset(`/img/works/${slug}-1000.avif`);
          hiRes.onload = () => {
            if (currentImage === image) setBackground(hiRes.src);
          };
        }

        show();
      }

      schedule();
    },
    { passive: true }
  );

  window.addEventListener(
    'scroll',
    () => {
      if (currentImage) schedule();
    },
    { passive: true }
  );

  window.addEventListener('pointerdown', () => {
    lenses.forEach(({ el }) => el.classList.add('is-click'));
  });

  window.addEventListener('pointerup', () => {
    lenses.forEach(({ el }) => el.classList.remove('is-click'));
  });

  document.addEventListener('mouseleave', hide);
}
