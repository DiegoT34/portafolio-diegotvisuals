import { isPendingTranslation } from './translation-rules.mjs';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HTTP = /^https?:\/\/\S+$/i;
const TEL = /^tel:\+?[0-9().\-\s]{6,}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LANGS = ['es', 'en', 'pt'];

function walk(value, path, output) {
  if (typeof value === 'string') {
    output.push([path, value]);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => walk(item, `${path}[${index}]`, output));
    return;
  }
  if (value && typeof value === 'object') {
    Object.entries(value).forEach(([key, item]) =>
      walk(item, path ? `${path}.${key}` : key, output)
    );
  }
}

function shape(value) {
  if (Array.isArray(value)) return value.map(shape);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, shape(value[key])])
    );
  }
  return typeof value;
}

function placeholders(value) {
  return [...String(value).matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
}

function readPath(source, path) {
  return path
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .reduce((node, key) => (node === null || node === undefined ? undefined : node[key]), source);
}

export function validateContent({ content, library, fileExists = () => true }) {
  const errors = [];
  const warnings = [];
  const fail = (path, message) => errors.push({ path, message });
  const warn = (path, message) => warnings.push({ path, message });
  const slugs = new Set((library.images ?? []).map((image) => image.slug));
  const { site, works, reels, services, bestWorks, skills, i18n } = content;

  if (content.manifest?.schemaVersion !== 1) {
    fail('manifest.schemaVersion', 'Versión de esquema desconocida.');
  }

  const requiredSite = [
    'name',
    'initials',
    'city',
    'email',
    'phoneLabel',
    'phoneHref',
    'whatsapp',
    'whatsappLabel',
    'instagram',
    'instagramLabel',
  ];
  requiredSite.forEach((key) => {
    if (typeof site?.[key] !== 'string' || !site[key].trim()) {
      fail(`site.${key}`, 'Campo obligatorio.');
    }
  });
  if (!EMAIL.test(site?.email ?? '')) fail('site.email', 'Email inválido.');
  if (!TEL.test(site?.phoneHref ?? '')) fail('site.phoneHref', 'Enlace tel: inválido.');
  ['whatsapp', 'instagram'].forEach((key) => {
    if (!HTTP.test(site?.[key] ?? '')) fail(`site.${key}`, 'URL http(s) inválida.');
  });
  LANGS.forEach((lang) => {
    if (!site?.cv?.[lang]) fail(`site.cv.${lang}`, 'Falta el CV.');
    if (!fileExists(site?.cv?.[lang])) fail(`site.cv.${lang}`, 'El PDF no existe en disco.');
  });
  if (!Array.isArray(site?.stats) || site.stats.length === 0) {
    fail('site.stats', 'Añade al menos una cifra.');
  }
  ['experience', 'projects', 'clients'].forEach((id) => {
    if (!site?.stats?.some((stat) => stat.id === id)) {
      fail('site.stats', `Falta la cifra ${id}.`);
    }
  });
  (site?.stats ?? []).forEach((stat, index) => {
    if (!Number.isFinite(stat.value) || stat.value < 0) {
      fail(`site.stats[${index}].value`, 'Valor inválido.');
    }
    if (typeof stat.suffix !== 'string') {
      fail(`site.stats[${index}].suffix`, 'Sufijo inválido.');
    }
  });

  const categoryIds = new Set((works?.categories ?? []).map((category) => category.id));
  if (!categoryIds.has('todo')) fail('works.categories', 'Falta la categoría "todo".');
  const workSlugs = new Set();
  const usedImageSlugs = new Set();
  (works?.items ?? []).forEach((item, index) => {
    const path = `works.items[${index}]`;
    if (!SLUG.test(item.slug)) fail(`${path}.slug`, 'Slug inválido.');
    if (workSlugs.has(item.slug)) fail(`${path}.slug`, `Slug duplicado: ${item.slug}.`);
    workSlugs.add(item.slug);
    usedImageSlugs.add(item.slug);
    if (!categoryIds.has(item.cat)) fail(`${path}.cat`, `Categoría inexistente: ${item.cat}.`);
    if (!slugs.has(item.slug)) fail(`${path}.slug`, `La imagen ${item.slug} no está en la biblioteca.`);
    if (!fileExists(`/img/works/${item.slug}-1000.webp`)) {
      fail(`${path}.slug`, `Falta la variante de 1000 px de ${item.slug}.`);
    }
    if (!i18n?.es?.worksAlts?.[item.slug]) {
      fail(`i18n.es.worksAlts.${item.slug}`, 'Falta el alt en español.');
    }
    ['en', 'pt'].forEach((lang) => {
      const esAlt = i18n?.es?.worksAlts?.[item.slug];
      const alt = i18n?.[lang]?.worksAlts?.[item.slug];
      if (isPendingTranslation(esAlt, alt, `worksAlts.${item.slug}`)) {
        warn(
          `i18n.${lang}.worksAlts.${item.slug}`,
          alt === esAlt && alt ? 'Alt idéntico al español.' : 'Alt pendiente; se usará el español.'
        );
      }
    });
  });

  const reelIds = new Set();
  (reels ?? []).forEach((reel, index) => {
    const path = `reels[${index}]`;
    if (!SLUG.test(reel.id)) fail(`${path}.id`, 'Id inválido.');
    if (reelIds.has(reel.id)) fail(`${path}.id`, `Id duplicado: ${reel.id}.`);
    reelIds.add(reel.id);
    if (!fileExists(reel.src)) fail(`${path}.src`, 'El video no existe.');
    if (!fileExists(reel.poster)) fail(`${path}.poster`, 'El póster no existe.');
    if (!Number.isInteger(reel.version)) fail(`${path}.version`, 'Versión inválida.');
    LANGS.forEach((lang) => {
      if (!i18n?.[lang]?.reels?.items?.[reel.id]) {
        fail(`i18n.${lang}.reels.items.${reel.id}`, 'Falta el texto del reel.');
      }
    });
  });

  const serviceIds = new Set();
  (services ?? []).forEach((service, index) => {
    const path = `services[${index}]`;
    if (!SLUG.test(service.id)) fail(`${path}.id`, 'Id inválido.');
    if (serviceIds.has(service.id)) fail(`${path}.id`, `Id duplicado: ${service.id}.`);
    serviceIds.add(service.id);
    if (!Array.isArray(service.media) || service.media.length === 0) {
      fail(`${path}.media`, 'Añade al menos un medio.');
    }
    (service.media ?? []).forEach((media, mediaIndex) => {
      const mediaPath = `${path}.media[${mediaIndex}]`;
      if (media.type === 'image') {
        usedImageSlugs.add(media.slug);
        if (!slugs.has(media.slug)) fail(`${mediaPath}.slug`, 'Imagen fuera de la biblioteca.');
        if (!fileExists(`/img/works/${media.slug}-1000.webp`)) {
          fail(`${mediaPath}.slug`, 'Falta la variante de 1000 px.');
        }
      }
      if (media.type === 'video') {
        if (!fileExists(media.src)) fail(`${mediaPath}.src`, 'El video no existe.');
        if (!fileExists(media.poster)) fail(`${mediaPath}.poster`, 'El póster no existe.');
      }
    });
    const esItem = i18n?.es?.services?.items?.[service.id];
    if (!esItem) fail(`i18n.es.services.items.${service.id}`, 'Falta el servicio.');
    ['en', 'pt'].forEach((lang) => {
      const item = i18n?.[lang]?.services?.items?.[service.id];
      if (!item || !esItem) return;
      if (item.tags.length !== esItem.tags.length) {
        fail(`i18n.${lang}.services.items.${service.id}.tags`, 'El número de tags no coincide con español.');
      }
      if (item.media.length !== service.media.length) {
        fail(`i18n.${lang}.services.items.${service.id}.media`, 'El número de descripciones no coincide con los medios.');
      }
    });
    if (service.rotate) {
      const valid =
        (Number.isFinite(service.rotate.interval) && service.rotate.interval > 0) ||
        (Array.isArray(service.rotate.range) &&
          service.rotate.range.length === 2 &&
          service.rotate.range[0] > 0 &&
          service.rotate.range[0] < service.rotate.range[1]);
      if (!valid) fail(`services[${index}].rotate`, 'Rotación inválida.');
    }
  });

  const caseIds = new Set();
  (bestWorks ?? []).forEach((item, index) => {
    const path = `bestWorks[${index}]`;
    if (!SLUG.test(item.id)) fail(`${path}.id`, 'Id inválido.');
    if (caseIds.has(item.id)) fail(`${path}.id`, `Id duplicado: ${item.id}.`);
    caseIds.add(item.id);
    usedImageSlugs.add(item.slug);
    if (!slugs.has(item.slug)) fail(`${path}.slug`, 'Imagen fuera de la biblioteca.');
    if (!fileExists(`/img/works/${item.slug}-1600.webp`)) {
      fail(`${path}.slug`, 'Falta la variante de 1600 px.');
    }
    if (!i18n?.es?.best?.items?.[item.id]) fail(`i18n.es.best.items.${item.id}`, 'Falta el caso.');
    const image = (library.images ?? []).find((entry) => entry.slug === item.slug);
    if (image && image.w < image.h) {
      warn(`${path}.slug`, 'La foto es vertical; el diseño de casos espera horizontal.');
    }
    const esTags = i18n?.es?.best?.items?.[item.id]?.tags ?? [];
    ['en', 'pt'].forEach((lang) => {
      const tags = i18n?.[lang]?.best?.items?.[item.id]?.tags;
      if (!Array.isArray(tags) || tags.length !== esTags.length) {
        fail(`i18n.${lang}.best.items.${item.id}.tags`, 'El número de tags no coincide con español.');
      }
    });
  });

  (library.images ?? []).forEach((image) => {
    if (!usedImageSlugs.has(image.slug)) {
      warn(`library.${image.slug}`, 'Imagen en la biblioteca sin usar.');
    }
  });
  const largeOriginals = (library.images ?? []).filter(
    (image) => (image.size ?? 0) > 8 * 1024 * 1024
  );
  if (largeOriginals.length) {
    warn(
      'library',
      `${largeOriginals.length} originales superan 8 MB; las variantes publicadas se generan optimizadas.`
    );
  }

  const toolIds = new Set();
  (skills?.tools ?? []).forEach((tool, index) => {
    const path = `skills.tools[${index}]`;
    if (!SLUG.test(tool.id)) fail(`${path}.id`, 'Id inválido.');
    if (toolIds.has(tool.id)) fail(`${path}.id`, `Id duplicado: ${tool.id}.`);
    toolIds.add(tool.id);
    if (![1, 2, 3].includes(tool.rank)) fail(`${path}.rank`, 'Nivel fuera de 1–3.');
    LANGS.forEach((lang) => {
      if (!i18n?.[lang]?.skills?.tools?.[tool.areaKey]?.area) {
        fail(`i18n.${lang}.skills.tools.${tool.areaKey}`, 'Falta el área.');
      }
    });
  });

  const aiIds = new Set();
  (skills?.aiTools ?? []).forEach((tool, index) => {
    const path = `skills.aiTools[${index}]`;
    if (!SLUG.test(tool.id)) fail(`${path}.id`, 'Id inválido.');
    if (aiIds.has(tool.id)) fail(`${path}.id`, `Id duplicado: ${tool.id}.`);
    aiIds.add(tool.id);
    if (![1, 2, 3].includes(tool.rank)) fail(`${path}.rank`, 'Nivel fuera de 1–3.');
    if (tool.nameKey) {
      LANGS.forEach((lang) => {
        if (!i18n?.[lang]?.skills?.ai?.[tool.nameKey]) {
          fail(`i18n.${lang}.skills.ai.${tool.nameKey}`, 'Falta el nombre traducido de la herramienta de IA.');
        }
      });
    }
  });

  const softKeys = new Set();
  (skills?.softSkills ?? []).forEach((key) => {
    if (!SLUG.test(key)) fail('skills.softSkills', `Clave inválida: ${key}.`);
    if (softKeys.has(key)) fail('skills.softSkills', `Clave duplicada: ${key}.`);
    softKeys.add(key);
    LANGS.forEach((lang) => {
      if (!i18n?.[lang]?.skills?.soft?.[key]) {
        fail(`i18n.${lang}.skills.soft.${key}`, 'Falta la soft skill.');
      }
    });
  });

  const esStrings = [];
  walk(i18n?.es ?? {}, '', esStrings);
  LANGS.slice(1).forEach((lang) => {
    if (JSON.stringify(shape(i18n?.[lang])) !== JSON.stringify(shape(i18n?.es))) {
      fail(`i18n.${lang}`, 'La forma no coincide con español.');
    }
  });
  esStrings.forEach(([path, value]) => {
    if (!value.trim()) fail(`i18n.es.${path}`, 'Texto vacío.');
    LANGS.slice(1).forEach((lang) => {
      const translated = readPath(i18n?.[lang], path);
      if (typeof translated !== 'string') {
        fail(`i18n.${lang}.${path}`, 'Falta la traducción.');
        return;
      }
      if (!translated.trim()) fail(`i18n.${lang}.${path}`, 'Texto vacío.');
      else if (isPendingTranslation(value, translated, path)) {
        warn(`i18n.${lang}.${path}`, 'Idéntico al español.');
      }
      const expected = placeholders(value);
      if (expected.length && JSON.stringify(placeholders(translated)) !== JSON.stringify(expected)) {
        fail(`i18n.${lang}.${path}`, `Faltan placeholders: ${expected.join(', ')}.`);
      }
    });
  });

  LANGS.forEach((lang) => {
    const meta = i18n?.[lang]?.meta ?? {};
    if (typeof meta.title === 'string' && meta.title.length > 60) {
      warn(`i18n.${lang}.meta.title`, 'El título SEO supera 60 caracteres.');
    }
    if (typeof meta.description === 'string' && meta.description.length > 160) {
      warn(`i18n.${lang}.meta.description`, 'La descripción SEO supera 160 caracteres.');
    }
  });

  if (!fileExists('/img/portrait-1500.webp')) {
    fail('site.portrait', 'Falta el retrato del hero.');
  }

  return { errors, warnings };
}
