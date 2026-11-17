/**
 * Utilidades puras del sistema i18n.
 * No tocan el DOM: se pueden probar con `node --test`.
 */

export const LANGUAGES = ['es', 'en', 'pt'];

const warned = new Set();

export function getByPath(source, path) {
  if (!source || typeof path !== 'string') return undefined;

  return path.split('.').reduce(
    (value, key) =>
      value === null || value === undefined ? undefined : value[key],
    source
  );
}

export function interpolate(template, vars = {}) {
  if (typeof template !== 'string') return template;

  return template.replace(/\{(\w+)\}/g, (match, key) => {
    const value = vars[key];
    return value === undefined || value === null ? match : String(value);
  });
}

export function pluralForm(value, lang, vars = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;

  const count = Number(vars.count ?? 0);
  // En ES/EN/PT el cero usa la forma plural ("0 fotos", no "0 foto").
  // Intl.PluralRules('pt') clasifica 0 como "one"; se fuerza "other".
  const rule = count === 0 ? 'other' : new Intl.PluralRules(lang).select(count);
  return value[rule] ?? value.other ?? value.one ?? '';
}

export function translate(dictionaries, lang, key, vars = {}) {
  const primary = getByPath(dictionaries[lang], key);
  const fallback = getByPath(dictionaries.es, key);
  const value = primary === undefined ? fallback : primary;

  if (value === undefined) {
    if (!warned.has(key)) {
      warned.add(key);
      console.warn(`[i18n] Missing key: ${key}`);
    }
    return key;
  }

  const resolved = pluralForm(value, lang, vars);
  return typeof resolved === 'string' ? interpolate(resolved, vars) : resolved;
}

export function pickLanguage(...candidates) {
  return candidates.find((candidate) => LANGUAGES.includes(candidate)) ?? 'es';
}
