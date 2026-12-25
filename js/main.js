import { initSmoothScroll, refreshScroll } from './modules/scroll.js';
import { initI18n } from './i18n/index.js';
import { initNav } from './modules/nav.js';
import { initLanguage } from './modules/language.js';
import { initMarquees } from './modules/marquee.js';
import { initWork } from './modules/work.js';
import { initFloatCarousel } from './modules/float-carousel.js';
import { initServices } from './modules/services.js';
import { initCases } from './modules/cases.js';
import { initSkills } from './modules/skills.js';
import { initAbout } from './modules/about.js';
import { initContact } from './modules/contact.js';
import { initReveals } from './modules/reveals.js';
import { initHero } from './modules/hero.js';
import { createLightbox } from './modules/lightbox.js';
import { initCursor } from './modules/cursor.js';
import { initPhotoLens } from './modules/lens.js';
import { initReels } from './modules/reels.js';
import { prefetchExtras } from './modules/prefetch.js';
import { asset } from './asset.js';

function bootstrap() {
  document.documentElement.classList.add('js');
  initI18n();
  document.body.classList.remove('is-loading');

  if ('serviceWorker' in navigator) {
    window.addEventListener(
      'load',
      () => {
        navigator.serviceWorker.register(asset('sw.js')).catch(() => {});
      },
      { once: true }
    );
  }

  if ('scrollRestoration' in history && !window.location.hash) {
    history.scrollRestoration = 'manual';
    window.scrollTo(0, 0);
  }

  initSmoothScroll();
  initCursor();
  initPhotoLens();

  const lightbox = createLightbox();

  initNav();
  initLanguage();
  initMarquees();
  initContact();
  initAbout();
  initSkills();
  initCases();
  initServices();
  initWork({ lightbox });
  initFloatCarousel({ lightbox });
  initReels();
  prefetchExtras();

  initReveals();
  initHero();

  // Recalcula posiciones cuando terminan de cargar fuentes e imágenes
  window.addEventListener('load', refreshScroll);
  document.fonts?.ready.then(refreshScroll);
  setTimeout(refreshScroll, 900);
  setTimeout(refreshScroll, 2200);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
