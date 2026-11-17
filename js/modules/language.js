import { getLanguage, onLanguageChange, setLanguage } from '../i18n/index.js';

export function initLanguage() {
  const root = document.querySelector('.lang');
  const button = document.getElementById('lang-button');
  const menu = document.getElementById('lang-menu');
  const code = document.getElementById('lang-code');

  if (!root || !button || !menu) return;

  const options = [...menu.querySelectorAll('[data-lang]')];
  let open = false;

  const sync = () => {
    const lang = getLanguage();
    code.textContent = lang.toUpperCase();

    options.forEach((option) => {
      const active = option.dataset.lang === lang;
      option.classList.toggle('is-active', active);
      option.setAttribute('aria-checked', String(active));
    });
  };

  const setOpen = (next) => {
    if (open === next) return;
    open = next;

    root.classList.toggle('is-open', open);
    button.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-hidden', String(!open));

    if (open) {
      window.dispatchEvent(new CustomEvent('dgv:langopen'));
      const active = options.find((option) => option.dataset.lang === getLanguage());
      // El menú pasa de visibility:hidden a visible en este mismo frame;
      // enfocar antes de que se recalcule el estilo no mueve el foco.
      requestAnimationFrame(() => (active ?? options[0])?.focus());
    }
  };

  button.addEventListener('click', () => setOpen(!open));

  button.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
    }
  });

  menu.addEventListener('keydown', (event) => {
    const index = options.indexOf(document.activeElement);

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      const next = (index + delta + options.length) % options.length;
      options[next].focus();
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      options[event.key === 'Home' ? 0 : options.length - 1].focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      button.focus();
    } else if (event.key === 'Tab') {
      setOpen(false);
    }
  });

  options.forEach((option) => {
    option.addEventListener('click', () => {
      const lang = option.dataset.lang;
      setOpen(false);
      button.focus();
      setLanguage(lang);
    });
  });

  document.addEventListener('pointerdown', (event) => {
    if (!root.contains(event.target)) setOpen(false);
  });

  window.addEventListener('dgv:menuopen', () => setOpen(false));

  sync();
  onLanguageChange(sync);
}
