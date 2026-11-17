import { verticalVideos } from '../data/videos.js';
import { bindAttr, bindText, t } from '../i18n/index.js';
import { stopScroll, startScroll } from './scroll.js';

export function initReels() {
  const rail = document.getElementById('reels-rail');
  const modal = document.getElementById('video-modal');
  const player = document.getElementById('video-modal-player');
  const caption = document.getElementById('video-modal-caption');

  if (!rail) return;

  rail.innerHTML = verticalVideos
    .map((video, index) => {
      const title = t(`reels.items.${video.id}.title`);
      const openLabel = t('reels.open', { title });

      return `
        <article class="reel-card" data-index="${index}" data-reel-id="${video.id}">
          <button class="reel-card__btn" type="button" data-index="${index}" aria-label="${openLabel}">
            <span class="reel-card__media">
              <span class="reel-card__skeleton" aria-hidden="true"></span>
              <video
                src="${video.src}"
                poster="${video.poster}"
                muted
                loop
                playsinline
                preload="none"
                aria-label="${title}"
              ></video>
              <span class="reel-card__shade" aria-hidden="true"></span>
              <span class="reel-card__play" aria-hidden="true"><span></span></span>
            </span>
          </button>
        </article>
      `;
    })
    .join('');

  const cards = [...rail.querySelectorAll('.reel-card')];
  const videos = [...rail.querySelectorAll('video')];

  cards.forEach((card, index) => {
    const { id } = verticalVideos[index];
    const button = card.querySelector('.reel-card__btn');
    const video = card.querySelector('video');

    bindAttr(button, 'aria-label', 'reels.open', () => ({
      title: t(`reels.items.${id}.title`),
    }));
    bindAttr(video, 'aria-label', `reels.items.${id}.title`);
  });

  cards.forEach((card) => {
    const video = card.querySelector('video');

    const ready = () => {
      card.classList.add('is-ready');
      video?.classList.add('is-loaded');
    };

    if (video) {
      if (video.readyState >= 2) ready();
      else {
        video.addEventListener('loadeddata', ready, { once: true });
        video.addEventListener('error', ready, { once: true });
      }
    }
  });

  // Reproducción: solo las tarjetas visibles del carrusel y solo cuando la
  // sección está cerca de la pantalla. Así se evita decodificar 5 videos a la vez.
  let railVisible = false;
  const visibleCards = new Set();

  const pauseAll = () => {
    videos.forEach((video) => video.pause());
  };

  const syncPlayback = () => {
    videos.forEach((video, index) => {
      const card = cards[index];
      if (railVisible && visibleCards.has(card)) {
        const play = video.play();
        if (play) play.catch(() => {});
      } else {
        video.pause();
      }
    });
  };

  const visibilityObserver = new IntersectionObserver(
    (entries) => {
      railVisible = entries[0].isIntersecting;
      syncPlayback();
    },
    { rootMargin: '320px 0px 320px 0px' }
  );

  visibilityObserver.observe(rail);

  const cardObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) visibleCards.add(entry.target);
        else visibleCards.delete(entry.target);
      });
      syncPlayback();
    },
    { root: rail, threshold: 0.35 }
  );

  cards.forEach((card) => cardObserver.observe(card));

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseAll();
    else syncPlayback();
  });

  // Flechas del carrusel
  const arrows = [...document.querySelectorAll('[data-reel-dir]')];
  const reelsNav = document.querySelector('.reels__nav');

  const updateArrows = () => {
    const max = rail.scrollWidth - rail.clientWidth;
    const atStart = rail.scrollLeft <= 4;
    const atEnd = rail.scrollLeft >= max - 4;
    const hasOverflow = max > 4;

    if (reelsNav) reelsNav.hidden = !hasOverflow;

    arrows.forEach((button) => {
      button.disabled = button.dataset.reelDir === '-1' ? atStart : atEnd;
    });
  };

  arrows.forEach((button) => {
    button.addEventListener('click', () => {
      const card = rail.querySelector('.reel-card');
      const gap = parseFloat(getComputedStyle(rail).columnGap) || 0;
      const step = card ? card.getBoundingClientRect().width + gap : 180;
      rail.scrollBy({ left: Number(button.dataset.reelDir) * step, behavior: 'smooth' });
    });
  });

  rail.addEventListener('scroll', updateArrows, { passive: true });
  window.addEventListener('resize', updateArrows);
  updateArrows();

  // Reproductor
  if (!modal || !player) return;

  const close = () => {
    if (modal.open) modal.close();
  };

  let activeIndex = -1;

  const open = (index) => {
    const video = verticalVideos[index];
    if (!video) return;

    activeIndex = index;
    pauseAll();

    player.src = video.src;
    player.poster = video.poster;
    player.muted = true;

    if (caption) {
      bindText(caption, 'reels.caption', () => {
        const active = verticalVideos[activeIndex];
        return {
          category: t(`reels.items.${active.id}.category`),
          title: t(`reels.items.${active.id}.title`),
        };
      });
    }

    if (!modal.open) modal.showModal();
    stopScroll();

    player.load();
    const play = player.play();
    if (play) play.catch(() => {});
  };

  rail.addEventListener('click', (event) => {
    const button = event.target.closest('.reel-card__btn');
    if (!button) return;
    open(Number(button.dataset.index));
  });

  modal
    .querySelector('.video-modal__close')
    ?.addEventListener('click', close);

  modal.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });

  modal.addEventListener('click', (event) => {
    if (event.target === modal) close();
  });

  modal.addEventListener('close', () => {
    player.pause();
    startScroll();
    syncPlayback();
  });
}
