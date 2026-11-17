import { stopScroll, startScroll } from './scroll.js';
import { onLanguageChange, t } from '../i18n/index.js';

export function initNav() {
  const header = document.querySelector('.site-header');
  const toggle = document.querySelector('.menu-toggle');
  const overlay = document.getElementById('menu-overlay');

  if (!header) return;

  const syncToggleLabel = () => {
    const open = document.body.classList.contains('menu-open');
    toggle?.setAttribute('aria-label', t(open ? 'a11y.menuClose' : 'a11y.menuOpen'));
  };

  const onScroll = () => {
    const hero = document.querySelector('.hero');
    const threshold = hero ? hero.offsetHeight - 72 : 48;
    header.classList.toggle('is-scrolled', window.scrollY > threshold);
  };

  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  // ---------- Menú móvil ----------
  const closeMenu = () => {
    document.body.classList.remove('menu-open');
    toggle?.setAttribute('aria-expanded', 'false');
    overlay?.setAttribute('aria-hidden', 'true');
    startScroll();
    syncToggleLabel();
  };

  const openMenu = () => {
    document.body.classList.add('menu-open');
    toggle?.setAttribute('aria-expanded', 'true');
    overlay?.setAttribute('aria-hidden', 'false');
    stopScroll();
    syncToggleLabel();
    window.dispatchEvent(new CustomEvent('dgv:menuopen'));
  };

  toggle?.addEventListener('click', () => {
    const isOpen = document.body.classList.contains('menu-open');
    isOpen ? closeMenu() : openMenu();
  });

  overlay?.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      closeMenu();
    });
  });

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && document.body.classList.contains('menu-open')) {
      closeMenu();
    }
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 900 && document.body.classList.contains('menu-open')) {
      closeMenu();
    }
  });

  window.addEventListener('dgv:langopen', () => {
    if (document.body.classList.contains('menu-open')) closeMenu();
  });

  syncToggleLabel();
  onLanguageChange(syncToggleLabel);

  // ---------- Enlace activo ----------
  const sections = [...document.querySelectorAll('main section[id]')];
  const navLinks = [...document.querySelectorAll('.site-nav a')];

  if (!sections.length || !navLinks.length) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = entry.target.id;
        navLinks.forEach((link) => {
          link.classList.toggle('is-active', link.getAttribute('href') === `#${id}`);
        });
      });
    },
    { rootMargin: '-42% 0px -52% 0px', threshold: 0 }
  );

  sections.forEach((section) => observer.observe(section));
}
