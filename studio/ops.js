function ensureAlts(content, slug, altEs) {
  ['es', 'en', 'pt'].forEach((lang) => {
    if (!content.i18n[lang].worksAlts) content.i18n[lang].worksAlts = {};
    content.i18n[lang].worksAlts[slug] = altEs;
  });
}

export function addGalleryItem(content, { slug, cat, altEs }) {
  if (!content.works.items.some((item) => item.slug === slug)) {
    content.works.items.push({ slug, cat });
  }
  ensureAlts(content, slug, altEs);
  return content;
}

export function removeGalleryItem(content, slug) {
  content.works.items = content.works.items.filter((item) => item.slug !== slug);
  ['es', 'en', 'pt'].forEach((lang) => {
    delete content.i18n[lang].worksAlts?.[slug];
  });
  return content;
}

export function moveGalleryItem(content, from, to) {
  const next = [...content.works.items];
  if (from < 0 || to < 0 || from >= next.length || to >= next.length || from === to) return content;
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  content.works.items = next;
  return content;
}

export function swapGalleryItems(content, from, to) {
  const next = [...content.works.items];
  if (from < 0 || to < 0 || from >= next.length || to >= next.length || from === to) return content;
  [next[from], next[to]] = [next[to], next[from]];
  content.works.items = next;
  return content;
}

export function setGalleryCategory(content, slugs, cat) {
  const selected = new Set(slugs);
  content.works.items.forEach((item) => {
    if (selected.has(item.slug)) item.cat = cat;
  });
  return content;
}

export function setBulkAlts(content, slugs, base, copyToOther = false) {
  const selected = new Set(slugs);
  let count = 0;
  content.works.items.forEach((item) => {
    if (!selected.has(item.slug)) return;
    count += 1;
    const alt = `${String(base).trim()} ${count}`;
    const langs = copyToOther ? ['es', 'en', 'pt'] : ['es'];
    langs.forEach((lang) => {
      if (!content.i18n[lang].worksAlts) content.i18n[lang].worksAlts = {};
      content.i18n[lang].worksAlts[item.slug] = alt;
    });
  });
  return content;
}

export function removeGalleryItems(content, slugs) {
  const selected = new Set(slugs);
  content.works.items = content.works.items.filter((item) => !selected.has(item.slug));
  ['es', 'en', 'pt'].forEach((lang) => {
    selected.forEach((slug) => delete content.i18n[lang].worksAlts?.[slug]);
  });
  return content;
}

export function countPhotoUsages(content, slug) {
  return {
    gallery: (content.works.items ?? []).filter((item) => item.slug === slug).length,
    services: (content.services ?? [])
      .filter((service) => service.media?.some((media) => media.slug === slug))
      .map((service) => service.id),
    cases: (content.bestWorks ?? [])
      .filter((item) => item.slug === slug)
      .map((item) => item.id),
  };
}

export function replacePhotoReferences(content, from, to) {
  const replace = (slug) => (slug === from ? to : slug);
  (content.works.items ?? []).forEach((item) => {
    item.slug = replace(item.slug);
  });
  (content.services ?? []).forEach((service) => {
    (service.media ?? []).forEach((media) => {
      if (media.type === 'image') media.slug = replace(media.slug);
    });
  });
  (content.bestWorks ?? []).forEach((item) => {
    item.slug = replace(item.slug);
  });
  ['es', 'en', 'pt'].forEach((lang) => {
    const alts = content.i18n[lang].worksAlts ?? {};
    if (Object.hasOwn(alts, from)) {
      alts[to] = alts[from];
      delete alts[from];
    }
  });
  return content;
}

const CATEGORY_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function addCategory(content, { id, label }) {
  if (typeof id !== 'string' || !CATEGORY_ID.test(id)) {
    throw new Error('Identificador de categoría inválido.');
  }
  if (content.works.categories.some((category) => category.id === id)) {
    throw new Error(`La categoría ${id} ya existe.`);
  }
  if (typeof label !== 'string' || !label.trim()) {
    throw new Error('Nombre de categoría inválido.');
  }
  content.works.categories.push({ id });
  ['es', 'en', 'pt'].forEach((lang) => {
    if (!content.i18n[lang].work) content.i18n[lang].work = {};
    if (!content.i18n[lang].work.categories) content.i18n[lang].work.categories = {};
    content.i18n[lang].work.categories[id] = label.trim();
  });
  return content;
}

export function moveCategory(content, from, to) {
  const list = content.works.categories;
  if (from < 0 || to < 0 || from >= list.length || to >= list.length || from === to) {
    return content;
  }
  // "Todo" es el filtro inicial del sitio: no se mueve ni se coloca nada antes.
  if (list[from].id === 'todo' || list[to].id === 'todo') return content;
  const next = [...list];
  const [category] = next.splice(from, 1);
  next.splice(to, 0, category);
  content.works.categories = next;
  return content;
}

// Versiones para el navegador: no importan node:path.
export function slugifyClient(value) {
  return String(value)
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function uniqueSlugClient(base, taken) {
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}

export function addReel(content, { id, src, poster, version, title, category }) {
  content.reels.push({ id, src, poster, version });
  ['es', 'en', 'pt'].forEach((lang) => {
    content.i18n[lang].reels.items[id] = { title, category };
  });
  return content;
}

export function removeReel(content, id) {
  const base = (value) => String(value ?? '').replace(/\?v=\d+$/, '');
  const reel = content.reels.find((item) => item.id === id);
  const usages = (content.services ?? []).filter((service) =>
    (service.media ?? []).some(
      (media) => media.type === 'video' && base(media.src) === base(reel?.src)
    )
  );
  if (usages.length) {
    throw new Error(`El reel ${id} está en uso en: ${usages.map((service) => service.id).join(', ')}.`);
  }
  content.reels = content.reels.filter((item) => item.id !== id);
  ['es', 'en', 'pt'].forEach((lang) => {
    delete content.i18n[lang].reels.items[id];
  });
  return content;
}

export function moveReel(content, from, to) {
  const next = [...content.reels];
  if (from < 0 || to < 0 || from >= next.length || to >= next.length || from === to) return content;
  const [reel] = next.splice(from, 1);
  next.splice(to, 0, reel);
  content.reels = next;
  return content;
}

export function replaceReel(content, id, { src, poster, version }) {
  const reel = content.reels.find((item) => item.id === id);
  if (!reel) throw new Error(`El reel ${id} no existe.`);
  const previous = reel.src;
  Object.assign(reel, { src, poster, version });
  // Los servicios que apuntaban al video anterior pasan al nuevo.
  (content.services ?? []).forEach((service) => {
    (service.media ?? []).forEach((media) => {
      if (media.type === 'video' && media.src === previous) {
        media.src = src;
        media.poster = poster;
        media.version = version;
      }
    });
  });
  return content;
}

export function addService(content, { id, title, short, description, tags }) {
  content.services.push({ id, media: [], rotate: null });
  ['es', 'en', 'pt'].forEach((lang) => {
    content.i18n[lang].services.items[id] = {
      title,
      short,
      description,
      tags: [...tags],
      media: [],
    };
  });
  return content;
}

export function removeService(content, id) {
  content.services = content.services.filter((service) => service.id !== id);
  ['es', 'en', 'pt'].forEach((lang) => {
    delete content.i18n[lang].services.items[id];
  });
  return content;
}

export function addServiceMedia(content, serviceId, media) {
  const service = content.services.find((item) => item.id === serviceId);
  if (!service) return content;
  service.media.push(media);
  ['es', 'en', 'pt'].forEach((lang) => {
    const label = media.type === 'image' ? media.slug : 'Video';
    content.i18n[lang].services.items[serviceId].media.push(label);
  });
  return content;
}

export function removeServiceMedia(content, serviceId, index) {
  const service = content.services.find((item) => item.id === serviceId);
  if (!service) return content;
  service.media.splice(index, 1);
  ['es', 'en', 'pt'].forEach((lang) => {
    content.i18n[lang].services.items[serviceId].media.splice(index, 1);
  });
  return content;
}

export function moveServiceMedia(content, serviceId, from, to) {
  const service = content.services.find((item) => item.id === serviceId);
  if (!service) return content;
  const next = [...service.media];
  if (from < 0 || to < 0 || from >= next.length || to >= next.length || from === to) return content;
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  service.media = next;
  ['es', 'en', 'pt'].forEach((lang) => {
    const labels = content.i18n[lang].services.items[serviceId].media;
    const [label] = labels.splice(from, 1);
    labels.splice(to, 0, label);
  });
  return content;
}

export function setServiceRotation(content, serviceId, rotate) {
  const service = content.services.find((item) => item.id === serviceId);
  if (service) service.rotate = rotate;
  return content;
}

export function addCase(content, { id, slug, year, title, category, client, description, tags }) {
  content.bestWorks.push({ id, slug, year });
  ['es', 'en', 'pt'].forEach((lang) => {
    content.i18n[lang].best.items[id] = { title, category, client, description, tags: [...tags] };
  });
  return content;
}

export function removeCase(content, id) {
  content.bestWorks = content.bestWorks.filter((item) => item.id !== id);
  ['es', 'en', 'pt'].forEach((lang) => delete content.i18n[lang].best.items[id]);
  return content;
}

export function moveCase(content, from, to) {
  const next = [...content.bestWorks];
  if (from < 0 || to < 0 || from >= next.length || to >= next.length || from === to) return content;
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  content.bestWorks = next;
  return content;
}

export function duplicateService(content, id, newId) {
  const index = content.services.findIndex((service) => service.id === id);
  if (index < 0) throw new Error(`El servicio ${id} no existe.`);
  const source = content.services[index];
  content.services.splice(index + 1, 0, {
    ...source,
    id: newId,
    media: source.media.map((media) => ({ ...media })),
    rotate: source.rotate ? structuredClone(source.rotate) : null,
  });
  ['es', 'en', 'pt'].forEach((lang) => {
    const original = content.i18n[lang].services.items[id] ?? {};
    content.i18n[lang].services.items[newId] = {
      ...original,
      title: lang === 'es' ? `${original.title ?? ''} (copia)` : original.title,
      tags: [...(original.tags ?? [])],
      media: [...(original.media ?? [])],
    };
  });
  return content;
}

export function duplicateCase(content, id, newId) {
  const index = content.bestWorks.findIndex((item) => item.id === id);
  if (index < 0) throw new Error(`El caso ${id} no existe.`);
  const source = content.bestWorks[index];
  content.bestWorks.splice(index + 1, 0, { ...source, id: newId });
  ['es', 'en', 'pt'].forEach((lang) => {
    const original = content.i18n[lang].best.items[id] ?? {};
    content.i18n[lang].best.items[newId] = {
      ...original,
      title: lang === 'es' ? `${original.title ?? ''} (copia)` : original.title,
      tags: [...(original.tags ?? [])],
    };
  });
  return content;
}

export function addTool(content, { id, name, rank, areaKey }) {
  content.skills.tools.push({ id, name, rank, areaKey });
  return content;
}

export function removeTool(content, id) {
  content.skills.tools = content.skills.tools.filter((tool) => tool.id !== id);
  return content;
}

export function addAiTool(content, { id, name, rank, nameKey, labels }) {
  content.skills.aiTools.push({ id, name, rank, ...(nameKey ? { nameKey } : {}) });
  if (nameKey) {
    ['es', 'en', 'pt'].forEach((lang) => {
      content.i18n[lang].skills.ai[nameKey] = labels[lang];
    });
  }
  return content;
}

export function removeAiTool(content, id) {
  const tool = content.skills.aiTools.find((item) => item.id === id);
  content.skills.aiTools = content.skills.aiTools.filter((item) => item.id !== id);
  if (tool?.nameKey) {
    ['es', 'en', 'pt'].forEach((lang) => delete content.i18n[lang].skills.ai[tool.nameKey]);
  }
  return content;
}

export function addSoftSkill(content, { key, labels }) {
  content.skills.softSkills.push(key);
  ['es', 'en', 'pt'].forEach((lang) => {
    content.i18n[lang].skills.soft[key] = labels[lang];
  });
  return content;
}

export function removeSoftSkill(content, key) {
  content.skills.softSkills = content.skills.softSkills.filter((item) => item !== key);
  ['es', 'en', 'pt'].forEach((lang) => delete content.i18n[lang].skills.soft[key]);
  return content;
}

export function addArea(content, { key, labels }) {
  ['es', 'en', 'pt'].forEach((lang) => {
    content.i18n[lang].skills.tools[key] = { area: labels[lang] };
  });
  return content;
}

export function removeArea(content, key) {
  if (content.skills.tools.some((tool) => tool.areaKey === key)) {
    throw new Error(`El área ${key} está en uso.`);
  }
  ['es', 'en', 'pt'].forEach((lang) => delete content.i18n[lang].skills.tools[key]);
  return content;
}



