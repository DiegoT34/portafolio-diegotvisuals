import { gsap } from './scroll.js';

/**
 * Cursor personalizado: un anillo que invierte el fondo (mix-blend-mode)
 * y un punto central. Crece sobre elementos interactivos y se comprime al
 * hacer click. Solo se activa en equipos con puntero fino.
 */
export function initCursor() {
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const nodes = [...document.querySelectorAll('.cursor')];

  if (!finePointer || !nodes.length) {
    nodes.forEach((node) => node.remove());
    return;
  }

  document.documentElement.classList.add('has-custom-cursor');

  const setters = nodes.map((node) => ({
    x: gsap.quickTo(node, 'x', { duration: 0.18, ease: 'power3' }),
    y: gsap.quickTo(node, 'y', { duration: 0.18, ease: 'power3' }),
  }));

  const hoverSelector = [
    'a',
    'button',
    '.filter',
    '.service',
    '.soft__item',
    '.contact-card',
    '.case',
    '.work-card__btn',
    '.lightbox__slide',
  ].join(',');

  let visible = false;
  let lastHover = false;

  const show = () => {
    if (visible) return;
    visible = true;
    nodes.forEach((node) => node.classList.add('is-visible'));
  };

  const hide = () => {
    visible = false;
    nodes.forEach((node) => node.classList.remove('is-visible'));
  };

  window.addEventListener(
    'pointermove',
    (event) => {
      show();

      setters.forEach((setter) => {
        setter.x(event.clientX);
        setter.y(event.clientY);
      });

      const isHover = Boolean(event.target.closest?.(hoverSelector));
      if (isHover !== lastHover) {
        lastHover = isHover;
        nodes.forEach((node) => node.classList.toggle('is-hover', isHover));
      }
    },
    { passive: true }
  );

  window.addEventListener('pointerdown', () => {
    nodes.forEach((node) => node.classList.add('is-click'));
  });

  window.addEventListener('pointerup', () => {
    nodes.forEach((node) => node.classList.remove('is-click'));
  });

  document.addEventListener('mouseleave', hide);
  document.addEventListener('mouseenter', show);
}
