import { gsap, prefersReducedMotion } from './scroll.js';

/**
 * Asigna una variante de entrada a cada bloque marcado con [data-reveal].
 * Usa IntersectionObserver para que ninguna sección quede invisible,
 * incluso si el usuario salta de golpe a otra parte de la página.
 */
const variants = {
  a: { y: 54, opacity: 0, filter: 'blur(10px)' },
  b: { x: -28, y: 18, opacity: 0 },
  c: { scale: 0.965, y: 12, opacity: 0 },
};

export function initReveals() {
  const items = gsap.utils.toArray('[data-reveal]');
  if (!items.length || prefersReducedMotion) return;

  gsap.set(items, { opacity: 0 });

  const observer = new IntersectionObserver(
    (entries, obs) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;

        const el = entry.target;
        const from = variants[el.dataset.reveal] ?? variants.a;

        gsap.fromTo(
          el,
          from,
          {
            opacity: 1,
            x: 0,
            y: 0,
            scale: 1,
            filter: 'blur(0px)',
            duration: 1.2,
            ease: 'power3.out',
            clearProps: 'filter,transform',
          }
        );

        obs.unobserve(el);
      });
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0 }
  );

  items.forEach((item) => observer.observe(item));
}
