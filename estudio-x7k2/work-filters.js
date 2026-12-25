import { countPhotoUsages } from './ops.js';

const normalize = (value) =>
  String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function duplicateSlugs(items) {
  const counts = new Map();
  items.forEach((item) => counts.set(item.slug, (counts.get(item.slug) ?? 0) + 1));
  return [...counts.entries()].filter(([, count]) => count > 1).map(([slug]) => slug);
}

export function workUsageMap(content) {
  const map = {};
  (content.works?.items ?? []).forEach((item) => {
    map[item.slug] = countPhotoUsages(content, item.slug);
  });
  return map;
}

export function filterWorkItems({
  items,
  altTexts = {},
  usageMap = {},
  filter = 'todo',
  sysFilter = '',
  query = '',
}) {
  const duplicates = new Set(duplicateSlugs(items));
  const needle = normalize(query.trim());
  return items.filter((item) => {
    if (sysFilter === 'sys:missing-alt' && String(altTexts[item.slug] ?? '').trim()) return false;
    if (sysFilter === 'sys:unused') {
      const usage = usageMap[item.slug];
      if (usage && (usage.services.length || usage.cases.length)) return false;
    }
    if (sysFilter === 'sys:duplicates' && !duplicates.has(item.slug)) return false;
    if (filter !== 'todo' && item.cat !== filter) return false;
    if (needle && !normalize(`${item.slug} ${altTexts[item.slug] ?? ''}`).includes(needle)) {
      return false;
    }
    return true;
  });
}
