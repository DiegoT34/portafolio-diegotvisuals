import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export const prefersReducedMotion = window.matchMedia(
  '(prefers-reduced-motion: reduce)'
).matches;

let lenis = null;

const easeOutExpo = (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t));

export function initSmoothScroll() {
  if (prefersReducedMotion) return null;

  lenis = new Lenis({
    lerp: 0.085,
    smoothWheel: true,
    wheelMultiplier: 1,
    touchMultiplier: 1.4,
    easing: easeOutExpo,
  });

  lenis.on('scroll', ScrollTrigger.update);

  // Acceso para depuración y para desplazamientos programáticos
  window.lenis = lenis;

  gsap.ticker.add((time) => {
    lenis.raf(time * 1000);
  });
  gsap.ticker.lagSmoothing(0);

  // Anclas internas con desplazamiento compensado por el header
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;

    const id = link.getAttribute('href');
    if (!id || id === '#') return;

    const target = document.querySelector(id);
    if (!target) return;

    event.preventDefault();
    lenis.scrollTo(target, { offset: -82, duration: 1.4 });
  });

  return lenis;
}

export function stopScroll() {
  lenis?.stop();
  document.body.classList.add('is-locked');
}

export function startScroll() {
  lenis?.start();
  document.body.classList.remove('is-locked');
}

export function getLenis() {
  return lenis;
}

export function refreshScroll() {
  getLenis()?.resize();
  ScrollTrigger.refresh();
}

export { gsap, ScrollTrigger };
