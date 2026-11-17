import { gsap, prefersReducedMotion } from './scroll.js';

export function initHero() {
  const hero = document.querySelector('.hero');
  if (!hero) return;

  document.documentElement.classList.add('is-hero-intro');

  const markHeroReady = () => {
    document.documentElement.classList.remove('is-hero-intro');
    window.dispatchEvent(new CustomEvent('dgv:heroready'));
  };

  const title = hero.querySelector('.hero__title');
  const portrait = hero.querySelector('.hero__portrait');
  const inner = hero.querySelector('.hero__portrait-inner');
  const glow = hero.querySelector('.hero__glow');
  const metas = [...hero.querySelectorAll('.hero__meta')];

  // ---------- Efecto linterna sobre el retrato ----------
  initSpotlight(portrait);

  // ---------- Revelado de la foto de fondo ----------
  initBackgroundReveal(hero);

  // ---------- Sincronización con el scroll ----------
  // Se calcula siempre desde window.scrollY, así el estado del hero
  // se restaura al volver arriba aunque la página lleve mucho tiempo abierta.
  let frame = null;

  const update = () => {
    frame = null;

    const heroHeight = hero.offsetHeight || window.innerHeight;
    const progress = Math.min(1, Math.max(0, window.scrollY / heroHeight));

    if (title) {
      title.style.opacity = String(Math.max(0, 1 - progress * 1.15));
      title.style.transform = `translate3d(0, ${(-progress * 14).toFixed(2)}%, 0)`;
    }

    if (portrait) {
      portrait.style.transform = `translate3d(-50%, ${(progress * 8).toFixed(2)}%, 0)`;
      portrait.style.opacity = String(Math.max(0, 1 - progress * 1.2));
    }

    if (glow) {
      glow.style.opacity = String(Math.max(0, 1 - progress * 1.4));
    }

    metas.forEach((meta) => {
      meta.style.opacity = String(Math.max(0, 1 - progress * 2.4));
    });
  };

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };

  const startSync = () => {
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    window.addEventListener('pageshow', schedule);
  };

  // ---------- Entrada inicial ----------
  if (prefersReducedMotion) {
    markHeroReady();
    startSync();
    return;
  }

  const intro = gsap.timeline({
    defaults: { ease: 'power3.out' },
    delay: 0.2,
    onComplete: () => {
      markHeroReady();
      startSync();
    },
  });

  intro
    .from('.hero__line--small', {
      y: 24,
      opacity: 0,
      letterSpacing: '1.3em',
      duration: 1.3,
    })
    .from(
      '.hero__line--big',
      { y: 80, opacity: 0, duration: 1.6 },
      0.12
    )
    .from(inner, { y: 90, opacity: 0, duration: 1.7 }, 0.3)
    .from(
      '.hero__meta',
      { opacity: 0, y: 16, duration: 1, stagger: 0.12 },
      0.9
    );
}

function initSpotlight(portrait) {
  const reveal = document.getElementById('hero-portrait-reveal');
  if (!portrait || !reveal) return;

  let frame = null;
  let x = 0;
  let y = 0;
  let hideTimer = null;

  const paint = () => {
    frame = null;
    portrait.style.setProperty('--spot-x', `${x.toFixed(1)}px`);
    portrait.style.setProperty('--spot-y', `${y.toFixed(1)}px`);
  };

  const track = (event) => {
    const rect = portrait.getBoundingClientRect();
    x = event.clientX - rect.left;
    y = event.clientY - rect.top;
    if (!frame) frame = requestAnimationFrame(paint);
  };

  const activate = (event) => {
    clearTimeout(hideTimer);
    // En táctil, el primer toque coloca la linterna en el centro si el
    // evento no trae coordenadas útiles.
    if (event.pointerType === 'touch' && (x === 0 && y === 0)) {
      const rect = portrait.getBoundingClientRect();
      x = rect.width / 2;
      y = rect.height / 2;
      paint();
    }
    portrait.classList.add('is-spotlight');
    track(event);
  };

  const deactivate = () => {
    portrait.classList.remove('is-spotlight');
  };

  // Ratón y lápiz: entra, sigue y sale.
  portrait.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'touch') return;
    activate(event);
  });

  portrait.addEventListener('pointermove', (event) => {
    if (!portrait.classList.contains('is-spotlight')) return;
    track(event);
  });

  portrait.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'touch') return;
    deactivate();
  });

  // Táctil: tocar o arrastrar el dedo sobre el retrato revela la imagen.
  portrait.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch') return;
    activate(event);
  });

  portrait.addEventListener('pointerup', (event) => {
    if (event.pointerType !== 'touch') return;
    // La linterna se queda unos instantes para poder apreciarla.
    clearTimeout(hideTimer);
    hideTimer = setTimeout(deactivate, 1600);
  });

  portrait.addEventListener('pointercancel', (event) => {
    if (event.pointerType !== 'touch') return;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(deactivate, 900);
  });
}

/**
 * Revela la fotografía del fondo dentro de un círculo que sigue al puntero.
 *
 * En equipos sin hover (móvil/tablet) no hay cursor real: un "ratón
 * invisible" recorre el hero con una trayectoria suave y va descubriendo
 * la imagen. La animación se pausa cuando el hero sale de pantalla o la
 * pestaña queda oculta, y se vuelve estática con movimiento reducido.
 */
function initBackgroundReveal(hero) {
  const reveal = document.getElementById('hero-reveal');
  if (!reveal) return;

  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const autoMode = !finePointer.matches;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  let active = false;
  let raf = null;
  let targetX = 50;
  let targetY = 47;
  let currentX = 50;
  let currentY = 47;

  const paint = (x, y) => {
    reveal.style.setProperty('--reveal-x', `${x.toFixed(2)}%`);
    reveal.style.setProperty('--reveal-y', `${y.toFixed(2)}%`);
  };

  const show = () => {
    if (active) return;
    active = true;
    reveal.classList.add('is-active');
  };

  const hide = () => {
    if (!active) return;
    active = false;
    reveal.classList.remove('is-active');
  };

  // ---------- Escritorio: el círculo sigue al puntero ----------
  const followTick = () => {
    raf = null;

    const dx = targetX - currentX;
    const dy = targetY - currentY;

    currentX += dx * 0.22;
    currentY += dy * 0.22;
    paint(currentX, currentY);

    if (Math.abs(dx) + Math.abs(dy) > 0.08) {
      raf = requestAnimationFrame(followTick);
    } else {
      currentX = targetX;
      currentY = targetY;
      paint(currentX, currentY);
    }
  };

  const follow = (event) => {
    if (event.pointerType === 'touch') return;

    const rect = hero.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    targetX = clamp(((event.clientX - rect.left) / rect.width) * 100, 0, 100);
    targetY = clamp(((event.clientY - rect.top) / rect.height) * 100, 0, 100);

    if (!active) {
      currentX = targetX;
      currentY = targetY;
      paint(currentX, currentY);
      show();
    }

    if (!raf) raf = requestAnimationFrame(followTick);
  };

  if (!autoMode) {
    hero.addEventListener('pointermove', follow, { passive: true });
    hero.addEventListener('pointerleave', (event) => {
      if (event.pointerType !== 'touch') hide();
    });
    hero.addEventListener('pointercancel', hide);
  }

  // ---------- Móvil: ratón invisible con recorrido automático ----------
  if (!autoMode) return;

  if (prefersReducedMotion) {
    // Sin animación: un único destello fijo y suave.
    paint(50, 47);
    show();
    return;
  }

  let visible = true;
  let autoReady = false;
  let autoRaf = null;
  let autoTime = 0;
  let autoLast = 0;

  const autoTick = (now) => {
    autoRaf = null;
    if (!visible || document.hidden) return;

    // Se acumula el tiempo solo mientras la animación está viva para
    // evitar saltos al volver a la pestaña o al hero.
    if (!autoLast) autoLast = now;
    autoTime += Math.min(0.05, (now - autoLast) / 1000);
    autoLast = now;

    const t = autoTime;
    const x = 50 + 31 * Math.sin(t * 0.3) * Math.cos(t * 0.11 + 0.35);
    const y = 47 + 26 * Math.sin(t * 0.23) * Math.cos(t * 0.08 + 0.4);

    paint(clamp(x, 4, 96), clamp(y, 8, 90));
    autoRaf = requestAnimationFrame(autoTick);
  };

  const startAuto = () => {
    if (!autoReady || !visible || document.hidden || autoRaf) return;
    show();
    autoLast = 0;
    autoRaf = requestAnimationFrame(autoTick);
  };

  const stopAuto = () => {
    if (autoRaf) cancelAnimationFrame(autoRaf);
    autoRaf = null;
    autoLast = 0;
  };

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible) startAuto();
        else stopAuto();
      },
      { threshold: 0.05 }
    );
    observer.observe(hero);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopAuto();
    else startAuto();
  });

  // Pequeña espera para que el revelado aparezca después de la entrada.
  window.setTimeout(() => {
    autoReady = true;
    startAuto();
  }, 800);
}
