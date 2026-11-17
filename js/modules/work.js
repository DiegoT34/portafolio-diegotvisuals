import { works, categories } from '../data/works.js';
import { bindAll, bindAttr, bindText, t } from '../i18n/index.js';
import { gsap, ScrollTrigger, prefersReducedMotion } from './scroll.js';

const imagePath = (slug, width, format = 'webp') =>
  `/img/works/${slug}-${width}.${format}`;

/**
 * Intercala las categorías para que la retícula nunca se vea agrupada.
 * Es determinista: el orden es el mismo en cada carga.
 */
function interleave(items) {
  const groups = new Map();

  items.forEach((item) => {
    if (!groups.has(item.cat)) groups.set(item.cat, []);
    groups.get(item.cat).push(item);
  });

  const order = [...groups.keys()].sort(
    (a, b) => groups.get(b).length - groups.get(a).length
  );

  const output = [];
  let pending = true;

  while (pending) {
    pending = false;
    order.forEach((key) => {
      const group = groups.get(key);
      if (group.length) {
        output.push(group.shift());
        pending = true;
      }
    });
  }

  return output;
}

function cardMarkup(work, index) {
  const label = t(`work.categories.${work.cat}`);
  const alt = t(`worksAlts.${work.slug}`);
  const openLabel = t('work.openImage', { title: alt });
  const number = String(index + 1).padStart(2, '0');

  return `
    <figure class="work-card" data-cat="${work.cat}" data-slug="${work.slug}">
      <button
        class="work-card__btn"
        type="button"
        data-slug="${work.slug}"
        aria-label="${openLabel}"
      >
        <span class="work-card__skeleton" aria-hidden="true"></span>
        <picture>
          <source
            type="image/avif"
            data-srcset="${imagePath(work.slug, 480, 'avif')} 480w, ${imagePath(work.slug, 1000, 'avif')} 1000w, ${imagePath(work.slug, 1600, 'avif')} 1600w"
            sizes="(max-width: 680px) 50vw, (max-width: 1280px) 33vw, 25vw"
          />
          <img
            data-src="${imagePath(work.slug, 1000)}"
            data-srcset="${imagePath(work.slug, 480)} 480w, ${imagePath(work.slug, 1000)} 1000w, ${imagePath(work.slug, 1600)} 1600w"
            sizes="(max-width: 680px) 50vw, (max-width: 1280px) 33vw, 25vw"
            width="${work.w}"
            height="${work.h}"
            alt="${alt}"
            decoding="async"
          />
        </picture>
        <span class="work-card__overlay">
          <span class="work-card__cat">${label}</span>
          <span class="work-card__index">${number}</span>
          <span class="work-card__plus" aria-hidden="true">+</span>
        </span>
      </button>
    </figure>
  `;
}

const columnCount = () => {
  if (window.innerWidth >= 1280) return 4;
  if (window.innerWidth >= 900) return 3;
  return 2;
};

export function initWork({ lightbox }) {
  const grid = document.getElementById('work-grid');
  const filters = document.getElementById('work-filters');
  if (!grid || !filters) return;

  const ordered = interleave(works);
  const cards = new Map();
  const template = document.createElement('template');

  ordered.forEach((work, index) => {
    template.innerHTML = cardMarkup(work, index).trim();
    const card = template.content.firstElementChild;
    cards.set(work.slug, card);

    bindText(card.querySelector('.work-card__cat'), `work.categories.${work.cat}`);
    bindAttr(card.querySelector('img'), 'alt', `worksAlts.${work.slug}`);
    bindAttr(
      card.querySelector('.work-card__btn'),
      'aria-label',
      'work.openImage',
      () => ({ title: t(`worksAlts.${work.slug}`) })
    );
  });

  let columnsUsed = columnCount();
  let currentFilter = 'todo';
  let page = 0;
  let currentList = [];
  let busy = false;
  let pagerSectionVisible = false;

  const PAGE_SIZE = 10;
  const countLabel = document.getElementById('work-count');
  const pager = document.getElementById('work-pager');
  const pagerInfo = document.getElementById('work-pager-info');
  const pagerButtons = pager ? [...pager.querySelectorAll('[data-dir]')] : [];

  const filteredList = () =>
    currentFilter === 'todo'
      ? ordered
      : ordered.filter((work) => work.cat === currentFilter);

  const getPageCount = () =>
    Math.max(1, Math.ceil(filteredList().length / PAGE_SIZE));

  const pageList = () => {
    const list = filteredList();
    return list.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
  };

  const updateCount = () => {
    if (!countLabel) return;

    const total = filteredList().length;
    const shown = currentList.length;
    const pages = getPageCount();
    const key = pages > 1 ? 'work.countPartial' : 'work.count';

    bindText(countLabel, key, { shown, count: total });
  };

  const syncPagerVisibility = () => {
    if (!pager) return;
    pager.classList.toggle(
      'is-in-view',
      pagerSectionVisible && !pager.hidden
    );
  };

  const updatePager = () => {
    if (!pager) return;
    const pages = getPageCount();
    const show = pages > 1;
    pager.hidden = !show;
    syncPagerVisibility();

    pagerInfo.textContent = `${String(page + 1).padStart(2, '0')} / ${String(
      pages
    ).padStart(2, '0')}`;

    if (!show) return;

    pagerButtons.forEach((button) => {
      button.disabled =
        button.dataset.dir === 'prev' ? page === 0 : page === pages - 1;
    });
  };

  // Retícula masonry: coloca cada pieza en la columna más corta
  const layout = (list) => {
    const count = columnCount();
    columnsUsed = count;

    const columns = Array.from({ length: count }, () => {
      const col = document.createElement('div');
      col.className = 'work-col';
      return col;
    });
    const heights = new Array(count).fill(0);

    list.forEach((work) => {
      const card = cards.get(work.slug);
      if (!card) return;

      const target = heights.indexOf(Math.min(...heights));
      heights[target] += work.h / work.w;
      columns[target].append(card);
    });

    grid.replaceChildren(...columns);
  };

  currentList = pageList();
  layout(currentList);
  updateCount();
  updatePager();

  // Imágenes: se cargan por proximidad al viewport y con esqueleto
  setupLazyImages([...cards.values()]);
  prefetchGallery(ordered);

  // Filtros
  filters.innerHTML = categories
    .map(
      (cat, index) =>
        `<button class="filter${index === 0 ? ' is-active' : ''}" type="button" data-filter="${cat.id}" aria-pressed="${index === 0}" data-i18n="work.categories.${cat.id}">${t(`work.categories.${cat.id}`)}</button>`
    )
    .join('');

  bindAll(filters);

  // Revelado al hacer scroll
  if (!prefersReducedMotion) {
    gsap.set(grid.querySelectorAll('.work-card'), {
      opacity: 0,
      y: 46,
      filter: 'blur(10px)',
    });

    const observer = new IntersectionObserver(
      (entries, obs) => {
        const visible = entries.filter((entry) => entry.isIntersecting);
        if (!visible.length) return;

        gsap.to(
          visible.map((entry) => entry.target),
          {
            opacity: 1,
            y: 0,
            filter: 'blur(0px)',
            duration: 1.1,
            stagger: 0.045,
            ease: 'power3.out',
            clearProps: 'filter,transform',
          }
        );

        visible.forEach((entry) => obs.unobserve(entry.target));
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0 }
    );

    grid.querySelectorAll('.work-card').forEach((card) => observer.observe(card));
  }

  // -------- Filtrado --------
  const applyFilter = (id) => {
    if (busy) return;

    currentFilter = id;
    page = 0;
    currentList = pageList();
    layout(currentList);
    updatePager();
    updateCount();

    if (!prefersReducedMotion) {
      const shown = [...grid.querySelectorAll('.work-card')];
      gsap.set(shown, { clearProps: 'transform' });
      gsap.fromTo(
        shown,
        { opacity: 0, y: 22, filter: 'blur(8px)' },
        {
          opacity: 1,
          y: 0,
          filter: 'blur(0px)',
          duration: 0.7,
          stagger: 0.02,
          ease: 'power3.out',
          overwrite: true,
          clearProps: 'filter,transform',
        }
      );
    }

    ScrollTrigger.refresh();
  };

  filters.addEventListener('click', (event) => {
    if (busy) return;
    const button = event.target.closest('[data-filter]');
    if (!button) return;

    filters.querySelectorAll('.filter').forEach((filter) => {
      const active = filter === button;
      filter.classList.toggle('is-active', active);
      filter.setAttribute('aria-pressed', String(active));
    });

    applyFilter(button.dataset.filter);
  });

  const scrollToGrid = (duration = 0.8) => {
    const top = grid.getBoundingClientRect().top + window.scrollY - 100;
    if (window.lenis) {
      window.lenis.scrollTo(top, { duration });
    } else {
      window.scrollTo({ top, behavior: 'smooth' });
    }
  };

  const changePage = (delta) => {
    if (busy) return;

    const nextPage = page + delta;
    const pages = getPageCount();
    if (nextPage < 0 || nextPage >= pages) return;

    if (prefersReducedMotion) {
      page = nextPage;
      currentList = pageList();
      layout(currentList);
      updatePager();
      updateCount();
      scrollToGrid();
      return;
    }

    busy = true;
    pager?.classList.add('is-busy');
    pagerButtons.forEach((button) => {
      button.disabled = true;
    });

    const direction = delta > 0 ? 'next' : 'prev';
    const distance = window.innerWidth * 1.15;
    const outgoing = [...grid.querySelectorAll('.work-card')];
    const incomingOffset = direction === 'next' ? distance : -distance;

    // Sube al inicio de la retícula para que la succión se vea completa.
    scrollToGrid(0.45);

    setTimeout(() => {
      gsap.set(outgoing, { opacity: 1, y: 0, filter: 'blur(0px)' });

      gsap.to(outgoing, {
        x: direction === 'next' ? -distance : distance,
        scaleX: 1.9,
        scaleY: 0.45,
        opacity: 0,
        filter: 'blur(6px)',
        transformOrigin: direction === 'next' ? 'right center' : 'left center',
        duration: 0.75,
        ease: 'power4.in',
        stagger: { each: 0.025, from: 'start' },
        onComplete: () => {
          page = nextPage;
          currentList = pageList();
          layout(currentList);
          updatePager();
          updateCount();

          const incoming = [...grid.querySelectorAll('.work-card')];
          gsap.set(incoming, {
            opacity: 1,
            y: 0,
            x: incomingOffset,
            scaleX: 0.65,
            scaleY: 1,
            filter: 'blur(5px)',
          });

          gsap.to(incoming, {
            x: 0,
            scaleX: 1,
            scaleY: 1,
            opacity: 1,
            filter: 'blur(0px)',
            duration: 0.95,
            ease: 'power3.out',
            stagger: 0.03,
            clearProps: 'filter,transform,opacity',
            onComplete: () => {
              busy = false;
              pager?.classList.remove('is-busy');
              updatePager();
            },
          });
        },
      });
    }, 180);
  };

  pager?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-dir]');
    if (!button || button.disabled) return;
    changePage(button.dataset.dir === 'next' ? 1 : -1);
  });

  if (pager && grid) {
    const observer = new IntersectionObserver(
      (entries) => {
        pagerSectionVisible = entries[0].isIntersecting;
        syncPagerVisibility();
      },
      { rootMargin: '-12% 0px -12% 0px', threshold: 0 }
    );
    observer.observe(grid);
  }

  // -------- Apertura del visor --------
  grid.addEventListener('click', (event) => {
    const button = event.target.closest('.work-card__btn');
    if (!button) return;

    const index = currentList.findIndex(
      (work) => work.slug === button.dataset.slug
    );

    lightbox.open({
      items: currentList,
      index: Math.max(0, index),
    });
  });

  // -------- Reacomodo al cambiar de ancho --------
  let resizeFrame = null;

  const onResize = () => {
    if (resizeFrame) cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = null;
      if (columnCount() === columnsUsed) return;
      layout(currentList);
      ScrollTrigger.refresh();
    });
  };

  window.addEventListener('resize', onResize);

  // -------- Desenfoque ligado al scroll --------
  initScrollDefocus([...cards.values()]);
}

function initScrollDefocus(allCards) {
  const enabled =
    !prefersReducedMotion &&
    window.matchMedia('(pointer: fine)').matches &&
    window.innerWidth > 1024;

  if (!enabled) return;

  const active = new Set();

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) active.add(entry.target);
        else active.delete(entry.target);
      });
    },
    { rootMargin: '18% 0px 18% 0px' }
  );

  allCards.forEach((card) => observer.observe(card));

  let frame = null;

  const update = () => {
    frame = null;
    const vh = window.innerHeight;

    active.forEach((card) => {
      const rect = card.getBoundingClientRect();
      const center = rect.top + rect.height / 2;
      const distance = Math.abs(center - vh / 2) / (vh / 2);

      const blur = Math.max(0, Math.min(1.6, (distance - 0.62) * 7));
      const scale = 1 + Math.max(0, Math.min(0.015, (distance - 0.5) * 0.04));

      card.style.setProperty(
        '--card-blur',
        blur > 0.08 ? `${blur.toFixed(1)}px` : '0px'
      );
      card.style.setProperty('--card-scale', scale.toFixed(3));
    });
  };

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);

  allCards.forEach((card) => {
    card.addEventListener('pointerenter', () => {
      card.style.setProperty('--card-blur', '0px');
    });
  });

  update();
}

function setupLazyImages(allCards) {
  const cards = allCards;

  const load = (card) => {
    const img = card.querySelector('img');
    const source = card.querySelector('source');
    if (!img || !img.dataset.src) return;

    card.classList.add('is-near');

    const done = () => {
      img.classList.add('is-loaded');
      card.classList.add('is-ready');
    };

    img.addEventListener('load', done, { once: true });
    img.addEventListener(
      'error',
      () => card.classList.add('is-ready'),
      { once: true }
    );

    if (source?.dataset.srcset) {
      source.srcset = source.dataset.srcset;
      delete source.dataset.srcset;
    }

    if (img.dataset.srcset) {
      img.srcset = img.dataset.srcset;
      delete img.dataset.srcset;
    }

    img.src = img.dataset.src;
    delete img.dataset.src;
  };

  if (!('IntersectionObserver' in window)) {
    cards.forEach(load);
    return;
  }

  const observer = new IntersectionObserver(
    (entries, obs) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        load(entry.target);
        obs.unobserve(entry.target);
      });
    },
    { rootMargin: '700px 0px' }
  );

  cards.forEach((card) => observer.observe(card));
}

function prefetchGallery(list) {
  const connection = navigator.connection;
  if (
    connection?.saveData ||
    /(^|-)(2g|3g)$/.test(connection?.effectiveType ?? '')
  ) {
    return;
  }

  const start = () => {
    const size = (window.devicePixelRatio || 1) > 1.4 ? 1000 : 480;
    const urls = list.map((work) => `/img/works/${work.slug}-${size}.avif`);
    const CONCURRENCY = 2;
    let index = 0;
    let active = 0;

    const next = () => {
      while (active < CONCURRENCY && index < urls.length) {
        const url = urls[index++];
        active += 1;

        // Se descargan los bytes sin decodificar la imagen: llena la caché
        // sin consumir CPU ni memoria de decodificación.
        fetch(url, { priority: 'low' })
          .then((response) => (response.ok ? response.arrayBuffer() : null))
          .catch(() => null)
          .finally(() => {
            active -= 1;
            next();
          });
      }
    };

    next();
  };

  const begin = () => {
    if ('requestIdleCallback' in window) {
      requestIdleCallback(start, { timeout: 4000 });
    } else {
      setTimeout(start, 1400);
    }
  };

  // No descargar las 89 miniaturas hasta que el visitante se acerque a la
  // galería y deje de desplazarse: así la portada, el scroll y las primeras
  // imágenes no compiten con la precarga.
  const grid = document.getElementById('work-grid');
  if (!grid || !('IntersectionObserver' in window)) {
    begin();
    return;
  }

  let armed = false;
  let timer = null;

  const waitForPause = () => {
    if (!armed) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      armed = false;
      window.removeEventListener('scroll', waitForPause);
      begin();
    }, 1400);
  };

  window.addEventListener('scroll', waitForPause, { passive: true });

  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      armed = true;
      waitForPause();
    },
    { rootMargin: '400px 0px' }
  );

  observer.observe(grid);
}
