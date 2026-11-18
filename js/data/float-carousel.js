const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const numeric = (value, fallback, min, max) => {
  const number = Number(value);
  return Number.isFinite(number) ? clamp(number, min, max) : fallback;
};

export function floatDefaults() {
  return {
    enabled: true,
    speed: 42,
    count: 12,
    size: 96,
    source: 'library',
    slugs: [],
  };
}

export function floatConfig(site = {}) {
  const defaults = floatDefaults();
  const config = site.floatCarousel ?? {};
  return {
    enabled:
      typeof config.enabled === 'boolean' ? config.enabled : defaults.enabled,
    speed: numeric(config.speed, defaults.speed, 10, 180),
    count: numeric(config.count, defaults.count, 4, 30),
    size: numeric(config.size, defaults.size, 64, 160),
    source: config.source === 'works' ? 'works' : 'library',
    slugs: Array.isArray(config.slugs)
      ? config.slugs.filter((slug) => typeof slug === 'string')
      : [],
  };
}

function shuffle(items, rng) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(rng() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

export function selectFloatPhotos({ library, works = [], config, rng = Math.random }) {
  const entries = library?.images ?? [];
  const bySlug = new Map(entries.map((image) => [image.slug, image]));
  let slugs;

  if (config.slugs?.length) {
    slugs = [...new Set(config.slugs)].filter((slug) => bySlug.has(slug));
  } else if (config.source === 'works') {
    slugs = works.map((work) => work.slug).filter((slug) => bySlug.has(slug));
  } else {
    slugs = entries.map((image) => image.slug);
  }

  return shuffle(slugs, rng)
    .slice(0, config.count)
    .map((slug) => {
      const image = bySlug.get(slug);
      return { slug, w: image.w, h: image.h };
    });
}

export function duplicateForLoop(items) {
  return [...items, ...items];
}
