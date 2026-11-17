import { bestWorks } from '../data/best-works.js';
import { getWorkImage } from '../data/works.js';
import { bindAll, bindAttr, bindText, t } from '../i18n/index.js';
import { gsap, prefersReducedMotion } from './scroll.js';

const variants = [
  // zoom + desenfoque
  { from: { scale: 1, opacity: 1 }, to: { scale: 1.08, opacity: 0, filter: 'blur(10px)' } },
  // se va hacia la izquierda
  { from: { xPercent: 0, opacity: 1, rotate: 0 }, to: { xPercent: -14, opacity: 0, rotate: -2 } },
  // sube y se encoge
  { from: { yPercent: 0, scale: 1, opacity: 1 }, to: { yPercent: -22, scale: 0.92, opacity: 0 } },
  // cortina hacia arriba
  {
    from: { clipPath: 'inset(0% 0% 0% 0%)', opacity: 1 },
    to: { clipPath: 'inset(0% 0% 100% 0%)', opacity: 0 },
  },
  // se aleja
  { from: { scale: 1, opacity: 1 }, to: { scale: 0.9, opacity: 0 } },
  // se va hacia la derecha
  { from: { xPercent: 0, opacity: 1, rotate: 0 }, to: { xPercent: 14, opacity: 0, rotate: 2 } },
  // baja y se funde
  { from: { yPercent: 0, opacity: 1, scale: 1 }, to: { yPercent: 12, opacity: 0, scale: 1.04 } },
  // desenfoque puro
  { from: { opacity: 1, scale: 1 }, to: { opacity: 0, scale: 1.02, filter: 'blur(14px)' } },
];

export function initCases() {
  const container = document.getElementById('best-works');
  if (!container) return;

  container.innerHTML = bestWorks
    .map((work, index) => {
      const id = work.id;
      const title = t(`best.items.${id}.title`);
      const category = t(`best.items.${id}.category`);
      const client = t(`best.items.${id}.client`);
      const description = t(`best.items.${id}.description`);
      const alt = t('best.imageAlt', { title, category });
      const caseLabel = t('best.caseLabel', {
        number: String(index + 1).padStart(2, '0'),
      });
      const tags = [0, 1, 2]
        .map((tagIndex) => {
          const key = `best.items.${id}.tags.${tagIndex}`;
          return `<span data-i18n="${key}">${t(key)}</span>`;
        })
        .join('');

      return `
        <article class="case" data-case-id="${id}">
          <div class="case__inner">
            <span class="case__skeleton" aria-hidden="true"></span>
            <div class="case__media">
              <picture>
                <source
                  type="image/avif"
                  srcset="${getWorkImage(work.slug, 1000, 'avif')} 1000w, ${getWorkImage(work.slug, 1600, 'avif')} 1600w"
                  sizes="100vw"
                />
                <img
                  src="${getWorkImage(work.slug, 1600)}"
                  srcset="${getWorkImage(work.slug, 1000)} 1000w, ${getWorkImage(work.slug, 1600)} 1600w"
                  sizes="100vw"
                  alt="${alt}"
                  loading="${index < 2 ? 'eager' : 'lazy'}"
                  decoding="async"
                />
              </picture>
            </div>
            <div class="case__content">
              <div>
                <span class="case__index">${caseLabel}</span>
                <h3 class="case__title" data-i18n="best.items.${id}.title">${title}</h3>
                <p class="case__desc" data-i18n="best.items.${id}.description">${description}</p>
                <div class="case__tags">${tags}</div>
              </div>
              <div class="case__meta">
                <span><strong data-i18n="best.items.${id}.category">${category}</strong></span>
                <span data-i18n="best.items.${id}.client">${client}</span>
                <span>${work.year}</span>
              </div>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  bindAll(container);

  container.querySelectorAll('.case').forEach((card, index) => {
    const work = bestWorks[index];
    if (!work) return;

    bindText(card.querySelector('.case__index'), 'best.caseLabel', {
      number: String(index + 1).padStart(2, '0'),
    });

    bindAttr(
      card.querySelector('img'),
      'alt',
      'best.imageAlt',
      () => ({
        title: t(`best.items.${work.id}.title`),
        category: t(`best.items.${work.id}.category`),
      })
    );
  });

  container.querySelectorAll('.case').forEach((card) => {
    const img = card.querySelector('img');
    if (!img) return;

    const ready = () => card.classList.add('is-ready');

    if (img.complete && img.naturalWidth) ready();
    else {
      img.addEventListener('load', ready, { once: true });
      img.addEventListener('error', ready, { once: true });
    }
  });

  if (prefersReducedMotion || window.innerWidth <= 900) return;

  const cards = [...container.querySelectorAll('.case')];

  // Parallax sutil de cada fotografía
  cards.forEach((card) => {
    const image = card.querySelector('img');
    if (!image) return;

    gsap.fromTo(
      image,
      { yPercent: -4 },
      {
        yPercent: 4,
        ease: 'none',
        scrollTrigger: {
          trigger: card,
          start: 'top bottom',
          end: 'bottom top',
          scrub: true,
        },
      }
    );
  });

  // Salida distinta para cada pieza cuando la siguiente la cubre
  cards.forEach((card, index) => {
    const next = cards[index + 1];
    const inner = card.querySelector('.case__inner');
    if (!next || !inner) return;

    const variant = variants[index % variants.length];

    gsap.fromTo(inner, variant.from, {
      ...variant.to,
      ease: 'none',
      scrollTrigger: {
        trigger: next,
        start: 'top bottom',
        end: 'top top',
        scrub: true,
      },
    });
  });
}
