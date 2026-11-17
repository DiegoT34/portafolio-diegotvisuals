import { site } from '../data/site.js';
import { bindAll, t } from '../i18n/index.js';
import { gsap, prefersReducedMotion } from './scroll.js';

export function initAbout() {
  document.getElementById('about-lead')?.remove();
  const text = document.getElementById('about-text');
  const stats = document.getElementById('stats');
  const pillars = document.getElementById('pillars');

  if (text) {
    text.innerHTML = t('about.paragraphs')
      .map(
        (_, index) =>
          `<p data-i18n="about.paragraphs.${index}">${t(`about.paragraphs.${index}`)}</p>`
      )
      .join('');

    bindAll(text);
  }

  if (stats) {
    stats.innerHTML = site.stats
      .map(
        (stat) => `
          <div class="stat">
            <span class="stat__value" data-value="${stat.value}" data-suffix="${stat.suffix}">
              0${stat.suffix}
            </span>
            <p class="stat__label" data-i18n="about.stats.${stat.id}">${t(`about.stats.${stat.id}`)}</p>
          </div>
        `
      )
      .join('');

    bindAll(stats);
    animateStats(stats);
  }

  if (pillars) {
    const keys = ['editorial', 'process', 'punctual'];

    pillars.innerHTML = keys
      .map(
        (key) => `
          <li class="pillar" data-pillar="${key}">
            <h3 class="pillar__title" data-i18n="about.pillars.${key}.title">${t(`about.pillars.${key}.title`)}</h3>
            <p class="pillar__text" data-i18n="about.pillars.${key}.text">${t(`about.pillars.${key}.text`)}</p>
          </li>
        `
      )
      .join('');

    bindAll(pillars);
  }

  const frame = document.querySelector('.about__frame');
  const frameImage = frame?.querySelector('img');

  if (frame && frameImage) {
    const ready = () => frame.classList.add('is-ready');
    if (frameImage.complete && frameImage.naturalWidth) ready();
    else {
      frameImage.addEventListener('load', ready, { once: true });
      frameImage.addEventListener('error', ready, { once: true });
    }
  }
}

function animateStats(container) {
  const values = [...container.querySelectorAll('.stat__value')];
  if (!values.length) return;

  if (prefersReducedMotion) {
    values.forEach((value) => {
      value.textContent = `${value.dataset.value}${value.dataset.suffix}`;
    });
    return;
  }

  values.forEach((value) => {
    const target = Number(value.dataset.value);
    const suffix = value.dataset.suffix ?? '';
    const counter = { number: 0 };

    gsap.to(counter, {
      number: target,
      duration: 1.8,
      ease: 'power2.out',
      scrollTrigger: {
        trigger: container,
        start: 'top 88%',
        once: true,
      },
      onUpdate: () => {
        value.textContent = `${Math.round(counter.number)}${suffix}`;
      },
    });
  });
}
