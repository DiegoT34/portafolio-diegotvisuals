export const FIXED_IDENTICAL = new Set([
  'reels.open',
  'reels.caption',
  'best.imageAlt',
  'best.caseLabel',
  'hero.titleAria',
  'hero.portraitAlt',
  'about.imageAlt',
  'contact.qrAlt',
  'work.openImage',
  'work.filterLabel',
  'work.count.one',
  'work.count.other',
  'work.countPartial.one',
  'work.countPartial.other',
  'language.status',
]);

export function isPendingTranslation(es, translated, path) {
  if (typeof translated !== 'string' || !translated.trim()) return true;
  if (typeof es !== 'string') return false;
  return (
    translated === es &&
    es.trim().length > 12 &&
    !String(path).startsWith('a11y.') &&
    !FIXED_IDENTICAL.has(path)
  );
}
